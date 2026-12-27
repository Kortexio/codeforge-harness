"use strict";
/**
 * Tracks agent file edits per session/turn so the chat can Undo All, Review, and Restore checkpoint.
 * Shell-side edits are not recorded.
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
exports.OriginalContentProvider = exports.EditJournal = void 0;
exports.getEditJournal = getEditJournal;
exports.createSubRunJournal = createSubRunJournal;
exports.initEditJournal = initEditJournal;
exports.toWorkspaceRel = toWorkspaceRel;
exports.absFromRel = absFromRel;
const crypto_1 = require("crypto");
const events_1 = require("events");
const path = __importStar(require("path"));
const stateDb_1 = require("../storage/stateDb");
const attribution_1 = require("./attribution");
const sessionContext_1 = require("../storage/sessionContext");
let entrySeq = 0;
class EditJournal {
    entries = [];
    /** The session the panel is showing: listPending, accept, revertPath and summary read it. */
    sessionId = null;
    model;
    turn = 0;
    /** Per session: turns whose pending bar has been accepted (implicit accept on next send). */
    acceptedTurns = new Map();
    /** Per session: paths accepted individually (other files in the same turn stay pending). */
    acceptedPaths = new Map();
    _emitter = new events_1.EventEmitter();
    /** Same call shape as vscode.Event: (listener) => Disposable. */
    onDidChange = (listener) => {
        this._emitter.on('change', listener);
        return { dispose: () => this._emitter.off('change', listener) };
    };
    fireChange() {
        this._emitter.emit('change');
    }
    setContext(sessionId, turn) {
        this.sessionId = sessionId;
        this.turn = turn;
    }
    setAttributionModel(model) {
        this.model = model;
    }
    getTurn() {
        return this.turn;
    }
    getSessionId() {
        return this.sessionId;
    }
    /**
     * Drops one session's captures (or the viewed session's when no id is given, or all of them
     * when no session is viewed). Other sessions in the journal are left alone.
     */
    clearSession(sessionId) {
        const sid = sessionId ?? this.sessionId;
        if (!sid) {
            this.entries = [];
            this.acceptedTurns.clear();
            this.acceptedPaths.clear();
            this.turn = 0;
            this.fireChange();
            return;
        }
        this.entries = this.entries.filter(e => e.sessionId !== sid);
        this.acceptedTurns.delete(sid);
        this.acceptedPaths.delete(sid);
        if (this.sessionId === sid) {
            this.sessionId = null;
            this.turn = 0;
        }
        this.fireChange();
    }
    /**
     * Recorder for one run: its captures are stored under `sessionId` and `turn`, whatever the
     * panel is showing. Used by the run's bridge so parallel runs do not share context.
     */
    recorder(sessionId, turn) {
        return {
            recordBeforeWrite: (filePath, readRaw, opts) => this.recordFor(sessionId, turn, filePath, readRaw, opts),
            rememberWritten: (filePath, content) => this.rememberFor(sessionId, turn, filePath, content),
        };
    }
    /**
     * Capture original content once per path per turn, before the write/edit/delete. Records under
     * the panel's session and turn; runs use `recorder()` instead.
     */
    async recordBeforeWrite(filePath, readRaw, opts) {
        if (!this.sessionId)
            return;
        await this.recordFor(this.sessionId, this.turn, filePath, readRaw, opts);
    }
    async recordFor(sid, turn, filePath, readRaw, opts) {
        const rel = normalizeRel(filePath);
        if (this.entries.some(e => e.sessionId === sid && e.turn === turn && e.path === rel)) {
            return;
        }
        const existing = await readRaw(filePath);
        const deleting = opts?.deleting === true;
        const kind = deleting
            ? 'delete'
            : existing === undefined
                ? 'create'
                : 'modify';
        this.entries.push({
            path: rel,
            seq: ++entrySeq,
            originalContent: existing === undefined ? null : existing,
            turn,
            sessionId: sid,
            kind,
        });
        this.persistEntry(this.entries[this.entries.length - 1]);
        this.fireChange();
    }
    /** Hash of the bytes the agent wrote, so a later restore can see user edits. */
    rememberWritten(filePath, content) {
        if (!this.sessionId)
            return;
        this.rememberFor(this.sessionId, this.turn, filePath, content);
    }
    rememberFor(sid, turn, filePath, content) {
        const rel = normalizeRel(filePath);
        const entry = [...this.entries].reverse().find(e => e.sessionId === sid && e.path === rel && e.turn === turn);
        if (!entry)
            return;
        const afterHash = (0, crypto_1.createHash)('sha256').update(content).digest('hex');
        this.persistEntry(entry, afterHash);
        if (!diskCheckpointsEnabled())
            return;
        try {
            (0, attribution_1.recordAddedLines)(entry.originalContent ?? '', content, rel, sid, this.model);
        }
        catch {
            /* attribution is a metric; the write already landed */
        }
    }
    turnAccepted(sid, turn) {
        return this.acceptedTurns.get(sid)?.has(turn) === true;
    }
    pathAccepted(sid, rel) {
        return this.acceptedPaths.get(sid)?.has(rel) === true;
    }
    markTurnAccepted(sid, turn) {
        let set = this.acceptedTurns.get(sid);
        if (!set) {
            set = new Set();
            this.acceptedTurns.set(sid, set);
        }
        set.add(turn);
    }
    markPathAccepted(sid, rel) {
        let set = this.acceptedPaths.get(sid);
        if (!set) {
            set = new Set();
            this.acceptedPaths.set(sid, set);
        }
        set.add(rel);
    }
    /**
     * Reload captures after the IDE restarts. In-memory entries for this session are replaced.
     */
    hydrate(sessionId) {
        if (!diskCheckpointsEnabled())
            return;
        let rows = [];
        try {
            rows = (0, stateDb_1.listFileCheckpoints)(sessionId);
        }
        catch {
            return;
        }
        this.sessionId = sessionId;
        this.entries = this.entries.filter(e => e.sessionId !== sessionId);
        const acceptedTurns = new Set();
        for (const row of rows) {
            const original = (0, stateDb_1.readBlob)(row.blobHash);
            this.entries.push({
                path: row.path,
                seq: row.seq,
                originalContent: row.kind === 'create' ? null : original ?? '',
                turn: row.turn,
                sessionId,
                kind: row.kind,
            });
            if (row.accepted)
                acceptedTurns.add(row.turn);
            if (row.seq > entrySeq)
                entrySeq = row.seq;
        }
        this.acceptedTurns.set(sessionId, acceptedTurns);
        this.fireChange();
    }
    /** Paths whose current bytes are not the bytes the agent wrote. */
    async divergedPaths(readRaw) {
        if (!this.sessionId || !diskCheckpointsEnabled())
            return [];
        const rows = (0, stateDb_1.listFileCheckpoints)(this.sessionId).filter(r => r.afterHash && !r.accepted);
        const diverged = [];
        for (const row of rows) {
            const current = await readRaw(row.path);
            const hash = (0, crypto_1.createHash)('sha256').update(current ?? '').digest('hex');
            if (current === undefined ? row.kind !== 'delete' : hash !== row.afterHash)
                diverged.push(row.path);
        }
        return diverged;
    }
    persistEntry(entry, afterHash) {
        if (!diskCheckpointsEnabled() || !entry.sessionId)
            return;
        try {
            const blobHash = (0, stateDb_1.putBlob)(entry.originalContent ?? '');
            (0, stateDb_1.upsertFileCheckpoint)({
                sessionId: entry.sessionId,
                turn: entry.turn,
                seq: entry.seq,
                path: entry.path,
                kind: entry.kind,
                blobHash,
                afterHash,
                accepted: this.turnAccepted(entry.sessionId, entry.turn) || this.pathAccepted(entry.sessionId, entry.path),
            });
        }
        catch {
            /* the in-memory journal still reverts this process */
        }
    }
    /** Paths this journal recorded (any state), in first-capture order. */
    recordedPaths() {
        return [...new Set(this.entries.map(e => e.path))];
    }
    /**
     * Take the entries of a finished sub-run into the journal of `sessionId`, the parent run's
     * session. It is passed explicitly: the panel may be showing another session by now. A path
     * this journal already holds for the same turn keeps its earlier original: that capture is
     * older than the sub-run's.
     */
    absorb(child, sessionId) {
        if (!sessionId || child === this)
            return;
        for (const e of child.entries) {
            const known = this.entries.some(x => x.sessionId === sessionId && x.turn === e.turn && x.path === e.path);
            if (known)
                continue;
            this.entries.push({ ...e, sessionId });
        }
        child.entries = [];
        this.fireChange();
    }
    /**
     * Undo sub-runs that conflict or failed. Each path goes back to the original of the earliest
     * capture among the given journals: a capture made before any of them wrote the path. Those
     * journals are emptied; nothing merges from them.
     */
    static async revertSubRuns(journals, ops) {
        const earliest = new Map();
        for (const j of journals) {
            for (const e of j.entries) {
                const cur = earliest.get(e.path);
                if (!cur || e.seq < cur.seq)
                    earliest.set(e.path, e);
            }
        }
        for (const e of earliest.values()) {
            if (e.originalContent === null) {
                try {
                    await ops.delete(e.path);
                }
                catch {
                    /* may already be gone */
                }
            }
            else {
                await ops.write(e.path, e.originalContent);
            }
        }
        for (const j of journals) {
            j.entries = [];
        }
        for (const j of journals)
            j.fireChange();
        return earliest.size;
    }
    /** Pending = turns not yet accepted, for the current session. */
    listPending() {
        const sid = this.sessionId;
        if (!sid)
            return [];
        return this.entries.filter(e => e.sessionId === sid && !this.turnAccepted(sid, e.turn) && !this.pathAccepted(sid, e.path));
    }
    listFromTurn(fromTurn) {
        if (!this.sessionId)
            return [];
        return this.entries.filter(e => e.sessionId === this.sessionId && e.turn >= fromTurn);
    }
    getOriginal(relPath, turn) {
        const rel = normalizeRel(relPath);
        const candidates = this.entries
            .filter(e => e.path === rel &&
            (turn === undefined || e.turn === turn) &&
            (!this.sessionId || e.sessionId === this.sessionId))
            .sort((a, b) => a.turn - b.turn);
        return candidates[0]?.originalContent;
    }
    async summary(readRaw) {
        const pending = this.listPending();
        const byPath = new Map();
        for (const e of pending) {
            if (!byPath.has(e.path))
                byPath.set(e.path, e);
        }
        let added = 0;
        let removed = 0;
        for (const e of byPath.values()) {
            const current = await readRaw(e.path);
            const before = e.originalContent ?? '';
            const after = current ?? '';
            const diff = lineDiffCounts(before, after);
            added += diff.added;
            removed += diff.removed;
        }
        return {
            files: byPath.size,
            added,
            removed,
            paths: [...byPath.keys()],
        };
    }
    /** Mark all current pending turns as accepted (hides the bar). */
    accept() {
        const sid = this.sessionId;
        if (!sid)
            return;
        const turns = new Set(this.listPending().map(e => e.turn));
        for (const turn of turns)
            this.markTurnAccepted(sid, turn);
        if (diskCheckpointsEnabled()) {
            try {
                for (const turn of turns)
                    (0, stateDb_1.markFileCheckpointsAccepted)(sid, turn);
            }
            catch {
                /* in-memory accept still hides the bar */
            }
        }
        this.fireChange();
    }
    /** Accept pending edits for one path (other pending files stay reviewable). */
    acceptPath(relPath) {
        const rel = normalizeRel(relPath);
        if (!this.sessionId)
            return;
        this.markPathAccepted(this.sessionId, rel);
        this.fireChange();
    }
    /** Revert a single pending path to its first captured original this session. */
    async revertPath(relPath, ops) {
        const rel = normalizeRel(relPath);
        if (!this.sessionId)
            return false;
        const sid = this.sessionId;
        const forPath = this.entries
            .filter(e => e.sessionId === sid && e.path === rel && !this.turnAccepted(sid, e.turn))
            .sort((a, b) => a.turn - b.turn);
        const first = forPath[0];
        if (!first)
            return false;
        if (first.originalContent === null) {
            try {
                await ops.delete(first.path);
            }
            catch {
                /* may already be gone */
            }
        }
        else {
            await ops.write(first.path, first.originalContent);
        }
        this.entries = this.entries.filter(e => !(e.sessionId === sid && e.path === rel));
        this.fireChange();
        return true;
    }
    /**
     * Revert all edits from `fromTurn` onward (inclusive), newest first.
     * Removes those journal entries afterward.
     */
    async revertTurns(fromTurn, ops) {
        if (!this.sessionId)
            return 0;
        const sid = this.sessionId;
        const toRevert = this.entries
            .filter(e => e.sessionId === sid && e.turn >= fromTurn)
            .sort((a, b) => b.turn - a.turn || b.path.localeCompare(a.path));
        // First original per path in ascending turn order (for restore)
        const firstByPath = new Map();
        for (const e of [...toRevert].sort((a, b) => a.turn - b.turn)) {
            if (!firstByPath.has(e.path))
                firstByPath.set(e.path, e);
        }
        for (const e of firstByPath.values()) {
            if (e.originalContent === null) {
                try {
                    await ops.delete(e.path);
                }
                catch {
                    /* may already be gone */
                }
            }
            else {
                await ops.write(e.path, e.originalContent);
            }
        }
        this.entries = this.entries.filter(e => !(e.sessionId === sid && e.turn >= fromTurn));
        if (diskCheckpointsEnabled()) {
            try {
                (0, stateDb_1.deleteFileCheckpointsFromTurn)(sid, fromTurn);
            }
            catch { /* in-memory revert already happened */ }
        }
        const accepted = this.acceptedTurns.get(sid);
        if (accepted) {
            for (const t of [...accepted]) {
                if (t >= fromTurn)
                    accepted.delete(t);
            }
        }
        this.fireChange();
        return firstByPath.size;
    }
    async undoAllPending(ops) {
        const pending = this.listPending();
        if (!pending.length)
            return 0;
        const minTurn = Math.min(...pending.map(e => e.turn));
        return this.revertTurns(minTurn, ops);
    }
}
exports.EditJournal = EditJournal;
function diskCheckpointsEnabled() {
    return !process.env.JEST_WORKER_ID || (0, sessionContext_1.sessionHomeConfigured)();
}
function workspaceRootFsPath() {
    try {
        // Lazy require so unit selftests can load EditJournal without vscode installed.
        // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
        const vs = require('vscode');
        return vs.workspace.workspaceFolders?.[0]?.uri.fsPath;
    }
    catch {
        return undefined;
    }
}
function normalizeRel(filePath) {
    const root = workspaceRootFsPath();
    let p = filePath.replace(/\\/g, '/');
    if (root) {
        const rootNorm = root.replace(/\\/g, '/');
        if (p.toLowerCase().startsWith(rootNorm.toLowerCase() + '/') || p.toLowerCase() === rootNorm.toLowerCase()) {
            p = p.slice(rootNorm.length).replace(/^\//, '');
        }
    }
    return p.replace(/^\.\//, '');
}
function lineDiffCounts(before, after) {
    const a = before.split(/\r?\n/);
    const b = after.split(/\r?\n/);
    // Simple LCS-free heuristic: count line-length delta when one side empty, else abs diff of lengths.
    if (!before && after)
        return { added: b.length, removed: 0 };
    if (before && !after)
        return { added: 0, removed: a.length };
    const max = Math.max(a.length, b.length);
    let added = 0;
    let removed = 0;
    for (let i = 0; i < max; i++) {
        const left = a[i];
        const right = b[i];
        if (left === undefined)
            added++;
        else if (right === undefined)
            removed++;
        else if (left !== right) {
            added++;
            removed++;
        }
    }
    return { added, removed };
}
const ORIGINAL_SCHEME = 'codeforge-original';
class OriginalContentProvider {
    journal;
    _onDidChange;
    onDidChange;
    constructor(journal) {
        this.journal = journal;
        // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
        const vs = require('vscode');
        this._onDidChange = new vs.EventEmitter();
        this.onDidChange = this._onDidChange.event;
    }
    provideTextDocumentContent(uri) {
        const rel = decodeURIComponent(uri.path.replace(/^\//, ''));
        const original = this.journal.getOriginal(rel);
        if (original === undefined)
            return '';
        if (original === null)
            return '';
        return original;
    }
    static uriFor(relPath) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
        const vs = require('vscode');
        return vs.Uri.from({
            scheme: ORIGINAL_SCHEME,
            path: '/' + relPath.replace(/\\/g, '/'),
        });
    }
    static get scheme() {
        return ORIGINAL_SCHEME;
    }
}
exports.OriginalContentProvider = OriginalContentProvider;
/** Shared journal used by the chat view and the workspace bridge. */
const journalSlots = new Map();
const journalFallback = { value: undefined };
function getEditJournal() {
    return (0, sessionContext_1.sessionBound)(journalSlots, journalFallback, () => new EditJournal());
}
/** A journal for one sub-run. It records under its own session key until the parent absorbs it. */
function createSubRunJournal(key, turn) {
    const journal = new EditJournal();
    journal.setContext(key, turn);
    return journal;
}
function initEditJournal() {
    const next = new EditJournal();
    journalFallback.value = next;
    const key = (0, sessionContext_1.sessionScopeKey)();
    if (key)
        journalSlots.set(key, next);
    return next;
}
/** Absolute or relative path → workspace-relative for diffs. */
function toWorkspaceRel(filePath) {
    return normalizeRel(filePath);
}
function absFromRel(relPath) {
    const root = workspaceRootFsPath();
    if (!root)
        return relPath;
    if (path.isAbsolute(relPath))
        return relPath;
    return path.join(root, relPath);
}
//# sourceMappingURL=editJournal.js.map