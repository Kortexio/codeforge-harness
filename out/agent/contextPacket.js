"use strict";
/**
 * Context packet — assembled each LLM round via Context Engine + Memory.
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
exports.buildContextPacket = buildContextPacket;
const vscode = __importStar(require("vscode"));
const agentPrefs_1 = require("../settings/agentPrefs");
const lsp = __importStar(require("../intelligence/lspBridge"));
const git = __importStar(require("../intelligence/gitTools"));
const workspaceIndex_1 = require("../intelligence/workspaceIndex");
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const knowledgePrefetch_1 = require("./knowledgePrefetch");
const stableFacts_1 = require("./stableFacts");
const engine_1 = require("../context/engine");
const providers_1 = require("../context/providers");
const sessionWiki_1 = require("../memory/sessionWiki");
const projectWiki_1 = require("../memory/projectWiki");
const projectStatus_1 = require("./projectStatus");
const clip_1 = require("./clip");
const stackMarkers_1 = require("./stackMarkers");
const child_process_1 = require("child_process");
const util_1 = require("util");
const execFileAsync = (0, util_1.promisify)(child_process_1.execFile);
async function buildContextPacket(opts) {
    await (0, workspaceIndex_1.ensureWorkspaceIndex)().catch(() => undefined);
    const facts = (0, stableFacts_1.normalizeFacts)(opts.facts);
    const ide = await gatherIdeState();
    const capabilities = await gatherToolCapabilities(opts.workspaceRoot, ide.gitAvailable);
    const prefetch = opts.includePrefetch
        ? await gatherWorkspacePrefetch(opts.workspaceRoot)
        : '';
    const lspOutline = await gatherActiveLspOutline();
    let retrieved = [];
    let retrieveNote = '';
    if (opts.includeRetrieve === true) {
        try {
            retrieved = (0, knowledgePrefetch_1.selectUsefulHits)(await (0, workspaceIndex_1.retrieveSnippets)(opts.task, opts.retrieveK ?? 6, {
                rerank: true,
                rerankFn: opts.rerankFn,
            }));
        }
        catch (err) {
            retrieveNote = `(retrieve failed: ${err instanceof Error ? err.message : String(err)})`;
            retrieved = [];
        }
    }
    const sources = [];
    const boost = new Set([...(opts.boostPaths || []), ...ide.editorPaths].map(p => p.replace(/\\/g, '/').toLowerCase()));
    const idePriority = boost.size ? 86 : 80;
    sources.push({
        kind: 'ide',
        priority: idePriority,
        content: [capabilities, ide.block, prefetch, lspOutline].filter(Boolean).join('\n\n'),
    });
    const f = (0, engine_1.factsSource)(facts);
    if (f)
        sources.push(f);
    if (opts.sessionId) {
        try {
            const wiki = await (0, sessionWiki_1.getSessionWikiStore)().load(opts.sessionId);
            const block = (0, sessionWiki_1.getSessionWikiStore)().formatForPrompt(wiki);
            if (block)
                sources.push({ kind: 'wiki_session', priority: 90, content: block });
        }
        catch {
            /* ignore */
        }
    }
    try {
        const project = (0, projectWiki_1.getProjectWikiStore)();
        if (project.isReady()) {
            const block = project.formatForPrompt();
            if (block)
                sources.push({ kind: 'wiki_project', priority: 85, content: block });
        }
    }
    catch {
        /* ignore */
    }
    try {
        const status = await (0, projectStatus_1.loadProjectStatus)(opts.workspaceRoot);
        const liveRepo = await gatherRepoSnapshot(opts.workspaceRoot);
        sources.push({
            kind: 'status',
            priority: 96,
            content: status
                ? (0, projectStatus_1.formatStatusForPrompt)(status, { liveRepo, sessionId: opts.sessionId })
                : (0, projectStatus_1.emptyStatusPrompt)(),
            noTruncate: true,
        });
    }
    catch {
        /* ignore */
    }
    try {
        const openFiles = ide.editorPaths ?? [];
        const extChunks = await (0, providers_1.getContextProviderRegistry)().collect({
            task: opts.task,
            openFiles,
        });
        for (const chunk of extChunks) {
            const body = chunk.title
                ? `### ${chunk.title}\n${chunk.content}`
                : chunk.content;
            if (!body.trim())
                continue;
            sources.push({
                kind: 'extension',
                priority: 75,
                content: body,
                tokensEstimate: chunk.tokensEstimate,
            });
        }
    }
    catch {
        /* ignore */
    }
    if (retrieved.length || retrieveNote) {
        const boosted = retrieved.filter(r => boost.has(r.path.replace(/\\/g, '/').toLowerCase()));
        const rest = retrieved.filter(r => !boost.has(r.path.replace(/\\/g, '/').toLowerCase()));
        const ordered = [...boosted, ...rest];
        const hitItems = ordered.map((h, i) => {
            const end = h.endLine ?? h.startLine;
            const limit = Math.max(1, end - h.startLine + 1);
            const sym = h.symbol ? ` ${h.symbol}` : '';
            const boostedHit = boost.has(h.path.replace(/\\/g, '/').toLowerCase());
            return {
                priority: (boostedHit ? 100 : 50) - i,
                text: `#### ${h.path}:${h.startLine}-${end}${sym} (${h.source ?? 'lexical'}${h.score !== undefined ? ` score=${h.score.toFixed(3)}` : ''})\n\`\`\`\n${h.text.slice(0, 600)}\n\`\`\`\n→ read { path: "${h.path}", startLine: ${h.startLine}, limit: ${limit} }`,
            };
        });
        sources.push({
            kind: 'retrieve',
            priority: boosted.length ? 78 : 70,
            content: ['### RETRIEVE', retrieveNote].filter(Boolean).join('\n'),
            items: [
                {
                    text: ['### RETRIEVE', retrieveNote].filter(Boolean).join('\n'),
                    priority: 200,
                },
                ...hitItems,
            ],
        });
    }
    if (opts.historyText?.trim()) {
        sources.push({
            kind: 'history',
            priority: 40,
            content: `### RECENT CHAT\n${(0, clip_1.clipData)(opts.historyText.trim(), 2200)}`,
        });
    }
    const budget = opts.budget ?? {
        ...engine_1.DEFAULT_BUDGET,
        total: (0, agentPrefs_1.readAiPref)('contextBudget', engine_1.DEFAULT_BUDGET.total),
    };
    const assembled = (0, engine_1.assembleContext)(sources, budget);
    const openRel = ide.openRelative;
    const badge = (0, workspaceIndex_1.contextBadge)(facts.keyPaths, retrieved.map(r => r.path), openRel);
    return {
        markdown: [
            '## CONTEXT PACKET',
            assembled.markdown,
            `### CONTEXT BADGE\n${badge.indexed} indexed · ${badge.inContext} in context · sources: ${assembled.included.join(', ')}`,
        ].join('\n\n'),
        retrieved,
        badge,
        included: assembled.included,
    };
}
async function gatherIdeState() {
    const editor = vscode.window.activeTextEditor;
    const lines = ['### IDE STATE'];
    const editorPaths = [];
    let openRelative;
    if (editor) {
        const rel = vscode.workspace.asRelativePath(editor.document.uri);
        openRelative = rel;
        editorPaths.push(rel);
        lines.push(`- Open: ${rel} (${editor.document.languageId})`);
        const sel = editor.document.getText(editor.selection);
        if (sel.trim()) {
            lines.push(`- Selection:\n\`\`\`\n${sel.slice(0, 800)}\n\`\`\``);
        }
    }
    else {
        lines.push('- Open: (none)');
    }
    // Headless bench mocks a window without the editor tab API. Missing groups must
    // not abort compaction (that surfaced as loopExit error and discarded the score).
    const tabs = (vscode.window.tabGroups?.all ?? [])
        .flatMap((g) => g.tabs ?? [])
        .map((t) => {
        const input = t.input;
        return input?.uri ? vscode.workspace.asRelativePath(input.uri) : undefined;
    })
        .filter((p) => !!p);
    const dirty = (vscode.workspace.textDocuments ?? [])
        .filter((d) => d.isDirty && !d.isUntitled)
        .map((d) => vscode.workspace.asRelativePath(d.uri));
    for (const p of [...dirty, ...tabs]) {
        if (!editorPaths.includes(p))
            editorPaths.push(p);
    }
    if (dirty.length) {
        lines.push(`- Dirty (recent edits): ${dirty.slice(0, 12).join(', ')}`);
    }
    if (tabs.length > 1) {
        lines.push(`- Open editors: ${tabs.slice(0, 12).join(', ')}`);
    }
    const diags = collectTopDiagnostics(15, editor?.document.uri);
    if (diags.length) {
        lines.push(`- Diagnostics (${diags.length}):`);
        for (const d of diags) {
            lines.push(`  · ${d}`);
        }
    }
    else {
        lines.push('- Diagnostics: none');
    }
    let gitAvailable = true;
    try {
        const status = await git.gitStatus();
        const short = status.split('\n').slice(0, 12).join(' | ');
        lines.push(`- Git: ${short.slice(0, 500)}`);
        const diff = await git.gitDiff();
        const snippet = diff.split('\n').slice(0, 20).join('\n');
        if (snippet && snippet !== '(empty)') {
            lines.push(`- Git diff (truncated):\n\`\`\`\n${snippet.slice(0, 1200)}\n\`\`\``);
        }
    }
    catch {
        gitAvailable = false;
        lines.push('- Git: (unavailable)');
    }
    return {
        block: lines.join('\n'),
        openRelative,
        editorPaths: editorPaths.slice(0, 24),
        gitAvailable,
    };
}
function gatherToolCapabilities(workspaceRoot, gitAvailable) {
    const indexed = (0, workspaceIndex_1.getIndexedCount)();
    const semantic = (0, workspaceIndex_1.hasSemanticEmbeddings)();
    return Promise.resolve([
        '### TOOL CAPABILITIES',
        `- Workspace root: ${workspaceRoot || '(none — ask user to open a folder)'}`,
        `- Git: ${gitAvailable ? 'available' : 'unavailable (git_* tools will fail)'}`,
        `- Index: ${indexed} paths cached; retrieve is ${semantic ? 'hybrid lexical+semantic' : 'lexical-only (embeddings not ready)'}`,
    ].join('\n'));
}
async function gatherWorkspacePrefetch(workspaceRoot) {
    const folder = workspaceRoot || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!folder)
        return '';
    const lines = ['### WORKSPACE PREFETCH'];
    try {
        const entries = await fs.readdir(folder, { withFileTypes: true });
        const all = entries
            .filter(e => !e.name.startsWith('.') && e.name !== 'node_modules')
            .map(e => (e.isDirectory() ? `${e.name}/` : e.name));
        const names = all.slice(0, 24);
        if (names.length) {
            const more = all.length > names.length ? ` …[+${all.length - names.length} entries]` : '';
            lines.push(`- Top-level: ${names.join(', ')}${more}`);
        }
    }
    catch {
        return '';
    }
    const found = [];
    for (const readme of ['README.md', 'README']) {
        try {
            await fs.access(path.join(folder, readme));
            found.push(readme);
        }
        catch {
            /* missing */
        }
    }
    const stacks = await (0, stackMarkers_1.detectWorkspaceStacks)(folder);
    found.push(...stacks.hints.map(h => h.slice(h.lastIndexOf(': ') + 2)));
    if (found.length) {
        lines.push(`- Markers: ${[...new Set(found)].slice(0, 12).join(', ')}`);
    }
    return lines.length > 1 ? lines.join('\n') : '';
}
async function gatherActiveLspOutline() {
    const editor = vscode.window.activeTextEditor;
    if (!editor)
        return '';
    try {
        const rel = vscode.workspace.asRelativePath(editor.document.uri);
        const symbols = await lsp.documentSymbols(editor.document.uri.fsPath);
        if (!symbols || symbols.startsWith('No symbols'))
            return '';
        const all = symbols.split('\n');
        const outline = all.slice(0, 40).join('\n') + (all.length > 40 ? `\n…[+${all.length - 40} symbols; use symbols tool]` : '');
        return [
            '### LSP OUTLINE (active file)',
            `File: ${rel}`,
            outline,
        ].join('\n');
    }
    catch {
        return '';
    }
}
function collectTopDiagnostics(limit, prefer) {
    const all = vscode.languages.getDiagnostics();
    const scored = [];
    for (const [uri, diags] of all) {
        const rel = vscode.workspace.asRelativePath(uri);
        const preferBoost = prefer && uri.toString() === prefer.toString() ? 10 : 0;
        for (const d of diags) {
            if (d.severity > vscode.DiagnosticSeverity.Warning)
                continue;
            const sev = vscode.DiagnosticSeverity[d.severity];
            scored.push({
                score: preferBoost + (d.severity === vscode.DiagnosticSeverity.Error ? 5 : 1),
                line: `${rel}:${d.range.start.line + 1} [${sev}] ${d.message.slice(0, 160)}`,
            });
        }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map(s => s.line);
}
async function gatherRepoSnapshot(workspaceRoot) {
    const folder = workspaceRoot || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!folder)
        return null;
    try {
        const [headRes, statusRes] = await Promise.all([
            execFileAsync('git', ['rev-parse', 'HEAD'], {
                cwd: folder,
                windowsHide: true,
                maxBuffer: 64 * 1024,
            }),
            execFileAsync('git', ['status', '--short', '--branch'], {
                cwd: folder,
                windowsHide: true,
                maxBuffer: 512 * 1024,
            }),
        ]);
        return ((0, projectStatus_1.parseRepoSnapshot)({
            head: (headRes.stdout || '').trim(),
            statusShort: (statusRes.stdout || statusRes.stderr || '').trim(),
        }) ?? null);
    }
    catch {
        return null;
    }
}
//# sourceMappingURL=contextPacket.js.map