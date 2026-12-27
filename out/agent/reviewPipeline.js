"use strict";
/**
 * Bug-hunt pipeline: deterministic signals → readonly sub-run per file → confirmed BUGS.md.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.runReviewPipeline = runReviewPipeline;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const agentLoop_1 = require("./agentLoop");
const clip_1 = require("./clip");
const oracle_1 = require("./oracle");
const reviewCore_1 = require("./reviewCore");
const MAX_FILES = 8;
const MAX_FILE_CHARS = 14000;
const WALK_SKIP = new Set(['bin', 'obj', 'node_modules', '.git', '.vs', '.CodeForge', 'TestResults', 'dist', 'out']);
function walk(root, rel = '', out = [], depth = 6) {
    if (depth < 0 || out.length > 400)
        return out;
    let entries = [];
    try {
        entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
    }
    catch {
        return out;
    }
    for (const e of entries) {
        if (WALK_SKIP.has(e.name))
            continue;
        const childRel = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory())
            walk(root, childRel, out, depth - 1);
        else if (/\.(cs|ts|tsx|js|jsx|py|go|java|kt|rs)$/i.test(e.name)) {
            try {
                const text = fs.readFileSync(path.join(root, childRel), 'utf8');
                if (text.length < 200_000)
                    out.push({ rel: childRel, text });
            }
            catch {
                /* unreadable */
            }
        }
    }
    return out;
}
function docsFor(root) {
    const out = [];
    for (const dir of ['docs', '']) {
        for (const name of oracle_1.nodeOracleFs.list(path.join(root, dir))) {
            if (/\.md$/i.test(name) && !/^(BUGS|CHANGELOG|LICENSE)/i.test(name))
                out.push(dir ? `${dir}/${name}` : name);
        }
    }
    return out.slice(0, 6);
}
/** Only when forced (/review): harness no longer auto-starts review from model size. */
async function runReviewPipeline(opts, o = {}) {
    const root = opts.workspaceRoot;
    if (!root)
        return undefined;
    if (!o.forced)
        return undefined;
    const reportPath = o.reportPath ?? 'BUGS.md';
    const shell = async (command) => {
        const r = await opts.bridge.execute({
            id: `review-${Date.now()}`,
            name: 'shell',
            arguments: { command },
            abortSignal: opts.abortSignal,
        });
        return r.success ? r.output : `exit 1\n${r.error ?? ''}`;
    };
    // 1. Deterministic signals, aggregated per file.
    opts.onStatus?.('Review: build, testes e diagnostics…');
    const signals = new Map();
    const addSignals = (m) => {
        for (const [file, list] of m)
            signals.set(file, [...(signals.get(file) ?? []), ...list]);
    };
    const oracle = (0, oracle_1.detectOracle)(root, oracle_1.nodeOracleFs);
    const failedTests = [];
    if (oracle) {
        for (const command of oracle.commands) {
            if (opts.cancelled())
                return undefined;
            const out = await shell(command);
            addSignals((0, reviewCore_1.parseCompilerSignals)(out, root, /\btest\b/.test(command) ? 'test' : 'build'));
            failedTests.push(...(0, oracle_1.parseFailedTests)(out));
        }
    }
    const diag = await opts.bridge.execute({ id: 'review-diag', name: 'diagnostics', arguments: {} });
    if (diag.success && diag.output) {
        for (const m of diag.output.matchAll(/^(.+?):(\d+)(?::\d+)?\s*\[(Error|Warning)\]\s*(.+)$/gm)) {
            const file = m[1].replace(/\\/g, '/');
            signals.set(file, [...(signals.get(file) ?? []), { line: Number(m[2]), code: m[3], msg: m[4], source: 'lsp' }]);
        }
    }
    // Style-only signals do not make a file a bug candidate.
    const bugSignals = new Map([...signals].map(([f, l]) => [f, l.filter(s => s.source !== 'format')]).filter(([, l]) => l.length));
    const signalCount = [...bugSignals.values()].reduce((s, l) => s + l.length, 0);
    // 2. Map: one readonly sub-run per candidate file.
    const files = walk(root);
    const candidates = (0, reviewCore_1.pickCandidateFiles)(files, bugSignals, MAX_FILES);
    if (!candidates.length)
        return undefined;
    const docs = docsFor(root);
    const all = [];
    opts.onTaskUpdate?.({
        id: `review-${Date.now()}`,
        name: `Review: ${candidates.length} files`,
        status: 'running',
        subtasks: candidates.map(c => ({ id: c, name: c, status: 'pending' })),
    });
    for (const [i, file] of candidates.entries()) {
        if (opts.cancelled())
            break;
        const text = files.find(f => f.rel === file)?.text ?? '';
        const fileSignals = [...signals].find(([k]) => k.toLowerCase().endsWith(file.toLowerCase()))?.[1] ?? [];
        const numbered = (0, reviewCore_1.numberLines)(text);
        opts.onStatus?.(`Review ${i + 1}/${candidates.length}: ${file}`);
        opts.onActivity?.({ kind: 'checkpoint', label: `Review: ${file}` });
        const reply = await (0, agentLoop_1.runAgentWithTools)({
            ...opts,
            humanInLoop: false,
            task: (0, reviewCore_1.mapPrompt)({
                file,
                numbered: numbered.length > MAX_FILE_CHARS ? (0, clip_1.clipData)(numbered, MAX_FILE_CHARS) : numbered,
                totalLines: text.split(/\r?\n/).length,
                signals: [...fileSignals, ...failedTests.slice(0, 5).map(t => ({ line: 0, code: 'TEST', msg: `failing: ${t}`, source: 'test' }))],
                docs,
            }),
            history: [],
            isolated: true,
            planMode: true,
            basePhase: 'explore',
            depth: 1,
            maxSteps: 8,
            hardCap: 10,
        });
        all.push(...(0, reviewCore_1.parseFindings)(reply, file).map(f => ({ ...f, file: f.file.includes('/') ? f.file : file })));
    }
    // 3. Reduce: confirm against the code, dedupe, order by confidence.
    const confirmed = (0, reviewCore_1.dedupeFindings)(all
        .map(f => {
        const rel = files.find(x => x.rel.toLowerCase() === f.file.toLowerCase() || x.rel.toLowerCase().endsWith(`/${f.file.toLowerCase()}`));
        return rel ? (0, reviewCore_1.confirmFinding)({ ...f, file: rel.rel }, rel.text) : undefined;
    })
        .filter((f) => !!f))
        .filter(f => f.file && f.line > 0)
        .sort((a, b) => Number(b.confirmed ?? false) - Number(a.confirmed ?? false) || b.confidence - a.confidence)
        .slice(0, o.maxFindings ?? 12);
    if (o.writeReport !== false) {
        const md = (0, reviewCore_1.formatBugsMd)(confirmed, { files: candidates, signals: signalCount });
        await opts.bridge.execute({ id: 'review-write', name: 'write', arguments: { path: reportPath, content: md } });
        opts.onActivity?.({ kind: 'tool', label: `write ${reportPath}`, tool: 'write', success: true });
    }
    return [
        `Review done: ${confirmed.length} bug(s) in ${candidates.length} file(s)${o.writeReport === false ? '' : ` → \`${reportPath}\``}.`,
        '',
        ...confirmed.map(f => `- ${f.file}:${f.line} — ${f.description || f.kind}${f.confirmed === false ? ' (unconfirmed)' : ''}`),
    ].join('\n');
}
//# sourceMappingURL=reviewPipeline.js.map