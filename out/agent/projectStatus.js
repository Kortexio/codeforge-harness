"use strict";
/**
 * Project handoff — written every turn by the harness (or via update_status), read on the next turn.
 * Lives under {workspace}/.CodeForge/memory/; sessions do not own it.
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
exports.DIGEST_MAX = exports.HISTORY_MAX = exports.STATUS_MD_FILENAME = exports.STATUS_FILENAME = void 0;
exports.emptyStatusPrompt = emptyStatusPrompt;
exports.normalizeEntry = normalizeEntry;
exports.normalizeStatusFile = normalizeStatusFile;
exports.normalizeStatus = normalizeStatus;
exports.buildDigest = buildDigest;
exports.statusBelongsToSession = statusBelongsToSession;
exports.formatStatusForPrompt = formatStatusForPrompt;
exports.stalenessLine = stalenessLine;
exports.formatStatusMarkdown = formatStatusMarkdown;
exports.shouldRequireStatusUpdate = shouldRequireStatusUpdate;
exports.shouldWriteHandoff = shouldWriteHandoff;
exports.loadProjectStatus = loadProjectStatus;
exports.loadProjectStatusFlat = loadProjectStatusFlat;
exports.appendProjectStatus = appendProjectStatus;
exports.retainStatusFiles = retainStatusFiles;
exports.saveProjectStatus = saveProjectStatus;
exports.buildHarnessEntry = buildHarnessEntry;
exports.finishTurn = finishTurn;
exports.salvageSessionProgress = salvageSessionProgress;
exports.discoverStatusRefs = discoverStatusRefs;
exports.parseRepoSnapshot = parseRepoSnapshot;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const clip_1 = require("./clip");
const readMemory_1 = require("./readMemory");
exports.STATUS_FILENAME = 'status.json';
exports.STATUS_MD_FILENAME = 'status.md';
exports.HISTORY_MAX = 20;
exports.DIGEST_MAX = 2000;
function emptyStatusPrompt() {
    return [
        '## PROJECT STATUS',
        'No status file yet (.CodeForge/memory/status.json).',
        'This block is where the work stopped. Answer that from here; do not scan the repo for it.',
        'Before the final reply, call update_status.',
    ].join('\n');
}
function normalizeEntry(input) {
    const files = (input.files ?? []).map(f => String(f).trim()).filter(Boolean).slice(0, 24);
    const refs = (input.refs ?? [])
        .map(r => ({ path: String(r.path ?? '').trim(), why: String(r.why ?? '').trim().slice(0, 160) }))
        .filter(r => r.path)
        .slice(0, 12);
    const dirty = (input.repo?.dirty ?? []).map(d => String(d).trim()).filter(Boolean).slice(0, 12);
    return {
        updatedAt: input.updatedAt || new Date().toISOString(),
        source: input.source === 'model' ? 'model' : 'harness',
        objective: (input.objective ?? '').trim().slice(0, 500),
        stoppedAt: (input.stoppedAt ?? '').trim().slice(0, 800),
        next: (input.next ?? '').trim().slice(0, 500),
        blockers: (input.blockers ?? '').trim().slice(0, 500),
        files,
        outcome: normalizeOutcome(input.outcome),
        repo: input.repo
            ? {
                head: String(input.repo.head ?? '').trim().slice(0, 64),
                branch: String(input.repo.branch ?? '').trim().slice(0, 120),
                dirty,
            }
            : undefined,
        refs: refs.length ? refs : undefined,
        sessionId: (input.sessionId ?? '').trim() || undefined,
    };
}
function normalizeOutcome(o) {
    if (o === 'blocked' ||
        o === 'max-steps' ||
        o === 'cancelled' ||
        o === 'error' ||
        o === 'done' ||
        o === 'stuck') {
        return o;
    }
    return 'done';
}
/** Promote flat v1 / partial objects into a v2 file. */
function normalizeStatusFile(data) {
    if (!data || typeof data !== 'object')
        return null;
    const raw = data;
    if (raw.version === 2 && raw.current && typeof raw.current === 'object') {
        const current = normalizeEntry(raw.current);
        const history = Array.isArray(raw.history)
            ? raw.history.map(normalizeEntry).slice(0, exports.HISTORY_MAX)
            : [];
        return {
            version: 2,
            current,
            history,
            digest: String(raw.digest ?? '').trim().slice(0, exports.DIGEST_MAX),
        };
    }
    if (typeof raw.stoppedAt === 'string' || typeof raw.objective === 'string') {
        const current = normalizeEntry({
            updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
            objective: String(raw.objective ?? ''),
            stoppedAt: String(raw.stoppedAt ?? ''),
            next: String(raw.next ?? ''),
            blockers: String(raw.blockers ?? ''),
            files: Array.isArray(raw.files) ? raw.files.map(String) : [],
            source: 'harness',
            outcome: 'done',
        });
        return { version: 2, current, history: [], digest: '' };
    }
    return null;
}
/** Flat view used by older callers (salvage, simple tests). */
function normalizeStatus(input) {
    const e = normalizeEntry(input);
    return {
        updatedAt: e.updatedAt,
        objective: e.objective,
        stoppedAt: e.stoppedAt,
        next: e.next,
        blockers: e.blockers,
        files: e.files,
    };
}
function buildDigest(opts) {
    const rolling = (opts.rollingSummary ?? '').trim();
    if (rolling)
        return (0, clip_1.clipData)(rolling, exports.DIGEST_MAX);
    const lines = opts.entries
        .map(e => e.stoppedAt.trim())
        .filter(Boolean)
        .slice(0, 12);
    if (!lines.length)
        return '';
    return (0, clip_1.clipData)(lines.join('\n'), exports.DIGEST_MAX);
}
function statusBelongsToSession(entry, sessionId) {
    const current = (sessionId ?? '').trim();
    const saved = (entry.sessionId ?? '').trim();
    return Boolean(current && saved && current === saved);
}
function formatStatusForPrompt(file, opts) {
    const cur = file.current;
    const sameSession = statusBelongsToSession(cur, opts?.sessionId);
    if (!opts?.statusQuestion && !sameSession) {
        return [
            '## PROJECT STATUS',
            'This status is a handoff from a previous session.',
            'The current request is only the new user message.',
            'Do not treat the previous objective as this chat\'s task.',
            cur.stoppedAt ? `Previous stop: ${cur.stoppedAt}` : '',
            cur.sessionId ? `Previous session: ${cur.sessionId}` : 'Previous session: (unknown)',
            'Before the final reply, call update_status for this session.',
        ]
            .filter(Boolean)
            .join('\n');
    }
    const stale = stalenessLine(cur.repo, opts?.liveRepo);
    const files = cur.files.filter(Boolean);
    const historyLines = file.history
        .slice(0, 5)
        .map(h => `- ${h.updatedAt.slice(0, 10)}: ${h.stoppedAt || '(empty)'}`)
        .filter(Boolean);
    const refs = (cur.refs ?? []).map(r => `- ${r.path}: ${r.why}`).filter(Boolean);
    return [
        '## PROJECT STATUS',
        stale,
        `Updated: ${cur.updatedAt}`,
        `Source: ${cur.source} · outcome: ${cur.outcome}`,
        `Objective: ${cur.objective || '(none)'}`,
        `Stopped at: ${cur.stoppedAt || '(none)'}`,
        `Next: ${cur.next || '(none)'}`,
        cur.blockers ? `Blockers: ${cur.blockers}` : '',
        files.length ? `Files: ${files.join(', ')}` : '',
        refs.length ? `Refs:\n${refs.join('\n')}` : '',
        file.digest ? `### Digest\n${file.digest}` : '',
        historyLines.length ? `### Earlier stops\n${historyLines.join('\n')}` : '',
        'Answer where the work stopped from this block. Before the final reply, call update_status.',
    ]
        .filter(Boolean)
        .join('\n');
}
function stalenessLine(saved, live) {
    if (!saved?.head || !live?.head)
        return '';
    if (saved.head === live.head) {
        const savedDirty = new Set(saved.dirty);
        const liveDirty = live.dirty;
        const changed = liveDirty.filter(d => !savedDirty.has(d));
        if (!changed.length && saved.dirty.length === liveDirty.length)
            return '';
        if (!changed.length)
            return '';
        return `Note: working tree changed since this status (${changed.slice(0, 6).join(', ')}). Treat Stopped at as prior to those edits.`;
    }
    return `Note: status is from ${saved.branch || 'unknown'}@${saved.head.slice(0, 8)}; HEAD is now ${live.branch || 'unknown'}@${live.head.slice(0, 8)}. Treat Stopped at as prior to later commits.`;
}
function formatStatusMarkdown(file) {
    const cur = file.current;
    const lines = [
        '# Project status',
        '',
        `Updated: ${cur.updatedAt}`,
        `Source: ${cur.source} · outcome: ${cur.outcome}`,
        '',
        `**Objective:** ${cur.objective || '(none)'}`,
        '',
        `**Stopped at:** ${cur.stoppedAt || '(none)'}`,
        '',
        `**Next:** ${cur.next || '(none)'}`,
    ];
    if (cur.blockers) {
        lines.push('', `**Blockers:** ${cur.blockers}`);
    }
    if (cur.files.length) {
        lines.push('', `**Files:** ${cur.files.join(', ')}`);
    }
    if (cur.refs?.length) {
        lines.push('', '## Refs', ...cur.refs.map(r => `- \`${r.path}\` — ${r.why}`));
    }
    if (file.digest) {
        lines.push('', '## Digest', '', file.digest);
    }
    if (file.history.length) {
        lines.push('', '## Earlier stops');
        for (const h of file.history.slice(0, 10)) {
            lines.push(`- ${h.updatedAt}: ${h.stoppedAt || '(empty)'}`);
        }
    }
    lines.push('');
    return lines.join('\n');
}
/**
 * Formerly blocked the final chat reply until update_status ran (extra LLM round).
 * Always false now — reply first; harness finishTurn writes the stop point afterward.
 */
function shouldRequireStatusUpdate(_opts) {
    return false;
}
function shouldWriteHandoff(opts) {
    if (opts.isolated)
        return false;
    if ((opts.depth ?? 0) > 0)
        return false;
    return true;
}
function statusPath(workspaceRoot) {
    return path.join((0, paths_1.projectMemoryDir)(workspaceRoot), exports.STATUS_FILENAME);
}
async function loadProjectStatus(workspaceRoot) {
    try {
        const raw = await fs.readFile(statusPath(workspaceRoot), 'utf8');
        return normalizeStatusFile(JSON.parse(raw));
    }
    catch {
        return null;
    }
}
/** Flat current for callers that only need objective/stoppedAt (salvage). */
async function loadProjectStatusFlat(workspaceRoot) {
    const file = await loadProjectStatus(workspaceRoot);
    if (!file)
        return null;
    const c = file.current;
    return {
        updatedAt: c.updatedAt,
        objective: c.objective,
        stoppedAt: c.stoppedAt,
        next: c.next,
        blockers: c.blockers,
        files: c.files,
    };
}
let writeChain = Promise.resolve();
async function writeAtomic(filePath, body) {
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, body, 'utf8');
    try {
        await fs.rename(tmp, filePath);
    }
    catch {
        await fs.writeFile(filePath, body, 'utf8');
        await fs.unlink(tmp).catch(() => undefined);
    }
}
/**
 * Append a handoff entry (or merge onto current). Serialised per process; atomic rename.
 */
async function appendProjectStatus(workspaceRoot, input) {
    const run = writeChain.then(() => appendProjectStatusUnlocked(workspaceRoot, input));
    writeChain = run.then(() => undefined, () => undefined);
    return run;
}
async function appendProjectStatusUnlocked(workspaceRoot, input) {
    const dir = await (0, paths_1.ensureDir)((0, paths_1.projectMemoryDir)(workspaceRoot));
    const existing = await loadProjectStatus(workspaceRoot);
    const entry = normalizeEntry({
        objective: input.objective,
        stoppedAt: input.stoppedAt,
        next: input.next,
        blockers: input.blockers,
        files: input.files,
        source: input.source,
        outcome: input.outcome,
        repo: input.repo,
        refs: input.refs,
        sessionId: input.sessionId,
    });
    let current;
    let history;
    if (input.mergeOntoCurrent && existing?.current) {
        current = normalizeEntry({
            ...existing.current,
            outcome: input.outcome ?? existing.current.outcome,
            files: uniqPaths([...(input.files ?? []), ...existing.current.files]),
            blockers: input.blockers || existing.current.blockers,
            repo: input.repo ?? existing.current.repo,
            refs: input.refs ?? existing.current.refs,
            sessionId: input.sessionId ?? existing.current.sessionId,
            updatedAt: new Date().toISOString(),
        });
        history = existing.history;
    }
    else if (existing?.current) {
        history = [existing.current, ...existing.history].slice(0, exports.HISTORY_MAX);
        current = entry;
    }
    else {
        history = [];
        current = entry;
    }
    const digest = buildDigest({
        rollingSummary: input.rollingSummary,
        entries: [current, ...history],
    });
    const file = { version: 2, current, history, digest };
    await writeAtomic(path.join(dir, exports.STATUS_FILENAME), JSON.stringify(file, null, 2));
    await writeAtomic(path.join(dir, exports.STATUS_MD_FILENAME), formatStatusMarkdown(file));
    return file;
}
/**
 * Paths a model may store on update_status. A path stays when this turn touched it
 * (read, list, or write) or it exists inside the workspace. Absolute paths, `..`
 * escapes, and names that are neither touched nor on disk are dropped.
 */
async function retainStatusFiles(workspaceRoot, files, touched) {
    const touchedKeys = new Set([...(touched ?? [])].map(p => (0, readMemory_1.canonicalizePathKey)(p)).filter(Boolean));
    const kept = [];
    const seen = new Set();
    for (const raw of files) {
        const display = String(raw ?? '').trim();
        const key = (0, readMemory_1.canonicalizePathKey)(display);
        if (!key || seen.has(key))
            continue;
        const inside = workspaceRoot ? workspaceFile(workspaceRoot, display) : undefined;
        let exists = false;
        if (inside) {
            try {
                await fs.access(inside);
                exists = true;
            }
            catch {
                exists = false;
            }
        }
        if (!exists && !touchedKeys.has(key))
            continue;
        seen.add(key);
        kept.push(display);
        if (kept.length >= 24)
            break;
    }
    return kept;
}
/** Resolved path of `rel` when it stays inside `root`. Absolute paths and `..` escapes return undefined. */
function workspaceFile(root, rel) {
    const cleaned = rel.replace(/\\/g, '/').trim();
    if (!cleaned || cleaned.includes('\0'))
        return undefined;
    if (/^[a-zA-Z]:/.test(cleaned) || cleaned.startsWith('/'))
        return undefined;
    const rootAbs = path.resolve(root);
    const abs = path.resolve(rootAbs, cleaned);
    const relTo = path.relative(rootAbs, abs);
    if (!relTo || relTo.startsWith('..') || path.isAbsolute(relTo))
        return undefined;
    return abs;
}
/** Convenience: model update_status → append as model source. */
async function saveProjectStatus(workspaceRoot, input) {
    const file = await appendProjectStatus(workspaceRoot, {
        ...input,
        source: 'model',
        outcome: input.outcome ?? 'done',
    });
    return file.current;
}
function uniqPaths(paths) {
    const seen = new Set();
    const out = [];
    for (const p of paths) {
        const k = p.replace(/\\/g, '/').toLowerCase();
        if (!p.trim() || seen.has(k))
            continue;
        seen.add(k);
        out.push(p.trim());
        if (out.length >= 24)
            break;
    }
    return out;
}
/**
 * Mechanical handoff when the model did not call update_status (or to merge outcome/files).
 */
function buildHarnessEntry(input) {
    const stopped = [input.actionsSummary, input.reviewLog].filter(Boolean).join(' · ').trim() ||
        'Turn ended without a model status update.';
    return normalizeEntry({
        source: 'harness',
        objective: input.task,
        stoppedAt: stopped.slice(0, 800),
        next: input.outcome === 'done' ? '' : 'Continue from the stop point above.',
        blockers: input.blockedReason || (input.openErrors ?? []).slice(0, 5).join('; '),
        files: input.files,
        outcome: input.outcome,
        repo: input.repo,
        refs: input.refs,
        sessionId: input.sessionId,
    });
}
async function finishTurn(opts) {
    if (!shouldWriteHandoff({ isolated: opts.isolated, depth: opts.depth }))
        return 'skipped';
    if (!opts.workspaceRoot)
        return 'skipped';
    if (opts.modelUpdated) {
        await appendProjectStatus(opts.workspaceRoot, {
            mergeOntoCurrent: true,
            outcome: opts.outcome,
            files: opts.files,
            blockers: opts.blockedReason || (opts.openErrors ?? []).slice(0, 5).join('; '),
            repo: opts.repo,
            refs: opts.refs,
            rollingSummary: opts.rollingSummary,
            sessionId: opts.sessionId ?? undefined,
        });
        return 'merged';
    }
    const entry = buildHarnessEntry({
        task: opts.task,
        actionsSummary: opts.actionsSummary,
        reviewLog: opts.reviewLog,
        files: opts.files,
        openErrors: opts.openErrors,
        outcome: opts.outcome,
        blockedReason: opts.blockedReason,
        repo: opts.repo,
        refs: opts.refs,
        sessionId: opts.sessionId ?? undefined,
    });
    await appendProjectStatus(opts.workspaceRoot, {
        ...entry,
        rollingSummary: opts.rollingSummary,
        sessionId: opts.sessionId ?? undefined,
    });
    return 'written';
}
/**
 * Session delete removes the chat only. If the project file has no stop point yet,
 * copy the session's last progress into the workspace file first.
 */
async function salvageSessionProgress(input) {
    const root = input.workspaceFolder?.trim();
    if (!root)
        return 'skipped';
    const existing = await loadProjectStatus(root);
    if (existing?.current?.stoppedAt)
        return 'kept';
    const stoppedAt = (input.rollingSummary || input.lastAssistant || input.plan || '').trim();
    const objective = (input.task || '').trim();
    if (!stoppedAt && !objective)
        return 'skipped';
    await appendProjectStatus(root, {
        source: 'harness',
        outcome: 'cancelled',
        objective,
        stoppedAt: stoppedAt || 'Session closed before a stop point was written.',
        next: '',
        blockers: (input.blockers || '').trim(),
        files: existing?.current?.files ?? [],
        rollingSummary: input.rollingSummary,
    });
    return 'written';
}
/** Discover plan / BUGS / cards / AGENTS paths that exist (refs only, no bodies). */
async function discoverStatusRefs(workspaceRoot) {
    if (!workspaceRoot)
        return [];
    const candidates = [
        { path: '.CodeForge/memory/plan.json', why: 'orchestrator plan' },
        { path: 'BUGS.md', why: 'review findings' },
        { path: 'AGENTS.md', why: 'project agent instructions' },
    ];
    const refs = [];
    for (const c of candidates) {
        try {
            await fs.access(path.join(workspaceRoot, c.path));
            refs.push(c);
        }
        catch {
            /* missing */
        }
    }
    try {
        const docs = path.join(workspaceRoot, 'docs');
        const names = await fs.readdir(docs);
        for (const name of names.filter(n => /^C\d+/i.test(n) && n.endsWith('.md')).slice(0, 6)) {
            refs.push({ path: `docs/${name}`, why: 'card' });
        }
    }
    catch {
        /* no docs */
    }
    return refs.slice(0, 12);
}
/**
 * Parse `git status --short --branch` and `git rev-parse HEAD` style outputs into a snapshot.
 * Pure — callers supply the strings (keeps this module free of vscode).
 */
function parseRepoSnapshot(opts) {
    const head = (opts.head ?? '').trim();
    if (!head || head === '(empty)')
        return undefined;
    const lines = (opts.statusShort ?? '').split(/\r?\n/).filter(Boolean);
    let branch = '';
    const dirty = [];
    for (const line of lines) {
        if (line.startsWith('##')) {
            const m = /^##\s+([^\s.]+)/.exec(line);
            branch = m?.[1] ?? '';
            continue;
        }
        const file = line.replace(/^..\s+/, '').trim();
        if (file)
            dirty.push(file.replace(/\\/g, '/'));
    }
    return { head: head.slice(0, 64), branch, dirty: dirty.slice(0, 12) };
}
//# sourceMappingURL=projectStatus.js.map