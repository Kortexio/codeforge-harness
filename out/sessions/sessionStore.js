"use strict";
/**
 * Persist AI chat sessions to ~/.CodeForge/ai/sessions/ (with globalState migration).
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
exports.SessionStore = void 0;
exports.parseSessionChatMode = parseSessionChatMode;
exports.sessionChatMode = sessionChatMode;
const vscode = __importStar(require("vscode"));
const crypto_1 = require("crypto");
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const stableFacts_1 = require("../agent/stableFacts");
const sessionGoal_1 = require("./sessionGoal");
const paths_1 = require("../storage/paths");
const sessionWiki_1 = require("../memory/sessionWiki");
const projectStatus_1 = require("../agent/projectStatus");
const transcriptLog_1 = require("../agent/transcriptLog");
const stateDb_1 = require("../storage/stateDb");
function parseSessionChatMode(value) {
    if (value === 'ask' || value === 'plan' || value === 'explore' || value === 'agent')
        return value;
    return undefined;
}
/** Stored mode when present; otherwise the new-chat default from settings. */
function sessionChatMode(stored, fallback) {
    return parseSessionChatMode(stored) ?? fallback;
}
const STORAGE_KEY = 'codeforge.ai.sessions.v2';
const LEGACY_KEY = 'codeforge.ai.sessions.v1';
const ACTIVE_KEY = 'codeforge.ai.activeSessionId';
const ACTIVE_BY_WORKSPACE_KEY = 'codeforge.ai.activeSessionByWorkspace';
const MAX_SESSIONS = 100;
const INDEX_FILE = 'index.json';
class SessionStore {
    context;
    _onDidChange = new vscode.EventEmitter();
    onDidChange = this._onDidChange.event;
    cache = null;
    ready;
    writeQueue = Promise.resolve();
    seenDataVersion = -1;
    writing = false;
    constructor(context) {
        this.context = context;
        this.ready = this.bootstrap();
    }
    async bootstrap() {
        await (0, paths_1.ensureHomeLayout)();
        await this.migrateFromGlobalState();
        await this.loadFromDisk();
    }
    async ensureReady() {
        await this.ready;
    }
    /** Resolves after the SQLite import so views can render the loaded sessions. */
    whenReady() {
        return this.ready;
    }
    list(opts) {
        this.reloadIfDbChanged();
        const workspace = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        let sessions = [...(this.cache ?? [])].map(normalizeSession);
        if (opts?.workspaceOnly && workspace) {
            sessions = sessions.filter(s => !s.workspaceFolder || s.workspaceFolder === workspace);
        }
        return sessions.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    }
    get(id) {
        return this.list().find(s => s.id === id);
    }
    getActiveId() {
        const ws = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (ws) {
            const map = this.context.globalState.get(ACTIVE_BY_WORKSPACE_KEY) ?? {};
            const id = map[(0, paths_1.workspaceHash)(ws)];
            if (id)
                return id;
        }
        return this.context.globalState.get(ACTIVE_KEY);
    }
    async setActiveId(id) {
        const ws = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (ws) {
            const map = {
                ...(this.context.globalState.get(ACTIVE_BY_WORKSPACE_KEY) ??
                    {}),
            };
            const key = (0, paths_1.workspaceHash)(ws);
            if (id) {
                map[key] = id;
            }
            else {
                delete map[key];
            }
            await this.context.globalState.update(ACTIVE_BY_WORKSPACE_KEY, map);
        }
        await this.context.globalState.update(ACTIVE_KEY, id ?? undefined);
    }
    latest() {
        return this.list({ workspaceOnly: true })[0] ?? this.list()[0];
    }
    async create(partial) {
        await this.ensureReady();
        const now = new Date().toISOString();
        const session = {
            id: (0, crypto_1.randomUUID)(),
            title: truncate(partial.task, 80),
            task: partial.task,
            state: 'running',
            messages: [],
            toolTraces: [],
            toolProtocol: [],
            checkpoints: [],
            workspaceFolder: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
            createdAt: now,
            updatedAt: now,
            model: partial.model,
            serverName: partial.serverName,
            mode: parseSessionChatMode(partial.mode),
        };
        const all = this.list();
        all.unshift(session);
        const trimmed = all.slice(0, MAX_SESSIONS);
        this.cache = trimmed;
        await this.persistChanged(session.id, { rewriteIndex: true });
        await this.setActiveId(session.id);
        await (0, sessionWiki_1.getSessionWikiStore)().ensure(session.id, partial.task);
        return session;
    }
    /** Opens `id` when it already exists; otherwise creates that id so a worker can resume the IDE session. */
    async ensureSession(id, partial) {
        await this.ensureReady();
        const existing = this.get(id);
        if (existing)
            return existing;
        const now = new Date().toISOString();
        const session = {
            id,
            title: truncate(partial.task, 80),
            task: partial.task,
            state: 'running',
            messages: [],
            toolTraces: [],
            toolProtocol: [],
            checkpoints: [],
            workspaceFolder: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
            createdAt: now,
            updatedAt: now,
            model: partial.model,
            serverName: partial.serverName,
            mode: parseSessionChatMode(partial.mode),
        };
        const all = this.list();
        all.unshift(session);
        this.cache = all.slice(0, MAX_SESSIONS);
        await this.persistChanged(session.id, { rewriteIndex: true });
        await this.setActiveId(session.id);
        await (0, sessionWiki_1.getSessionWikiStore)().ensure(session.id, partial.task);
        return session;
    }
    async appendMessage(id, role, content, extra) {
        await this.ensureReady();
        const all = this.list();
        const idx = all.findIndex(s => s.id === id);
        if (idx < 0)
            return undefined;
        const session = all[idx];
        const message = {
            role,
            content,
            timestamp: new Date().toISOString(),
        };
        if (extra?.reasoning)
            message.reasoning = extra.reasoning;
        if (extra?.timings)
            message.timings = extra.timings;
        if (extra?.checkpoint)
            message.checkpoint = extra.checkpoint;
        if (extra?.attachments?.length)
            message.attachments = extra.attachments;
        if (extra?.llmContent && extra.llmContent !== content)
            message.llmContent = extra.llmContent;
        session.messages.push(message);
        session.updatedAt = new Date().toISOString();
        if (role === 'user' && session.messages.filter(m => m.role === 'user').length === 1) {
            session.title = truncate(content, 80);
            session.task = content;
        }
        all.splice(idx, 1);
        all.unshift(session);
        this.cache = all;
        await this.persistChanged(session.id, { rewriteIndex: true, incremental: 'message' });
        return session;
    }
    async replaceLastAssistantMessage(id, content) {
        await this.ensureReady();
        const all = this.list();
        const idx = all.findIndex(s => s.id === id);
        if (idx < 0)
            return undefined;
        const session = all[idx];
        const last = session.messages[session.messages.length - 1];
        if (last?.role === 'assistant') {
            last.content = content;
            session.updatedAt = new Date().toISOString();
            await this.persistChanged(session.id, { rewriteIndex: true, incremental: 'message' });
            return session;
        }
        return this.appendMessage(id, 'assistant', content);
    }
    async updateMode(id, mode) {
        await this.ensureReady();
        const next = parseSessionChatMode(mode);
        if (!next)
            return this.get(id);
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session)
            return undefined;
        if (session.mode === next)
            return session;
        session.mode = next;
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(session.id, { rewriteIndex: true });
        return session;
    }
    async updateSessionTitle(id, title) {
        await this.ensureReady();
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session)
            return undefined;
        const next = title.replace(/\s+/g, ' ').trim();
        if (!next)
            return session;
        session.title = truncate(next, 80);
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(session.id, { rewriteIndex: true });
        return session;
    }
    async setGoal(id, text) {
        await this.ensureReady();
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session)
            return undefined;
        const goal = (0, sessionGoal_1.normalizeGoal)({ text, status: 'open' });
        if (!goal)
            return session;
        session.goal = goal;
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(session.id, { rewriteIndex: true });
        return session;
    }
    async completeGoal(id) {
        return this.setGoalStatus(id, 'done');
    }
    async blockGoal(id) {
        return this.setGoalStatus(id, 'blocked');
    }
    async setGoalStatus(id, status) {
        await this.ensureReady();
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session?.goal)
            return session;
        session.goal = { ...session.goal, status };
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(session.id, { rewriteIndex: true });
        return session;
    }
    /**
     * Clone a session up to (and including) `messageIndex` into a new session.
     * Does not mutate the source. Used by Branch → new tab.
     */
    async forkFrom(sourceId, messageIndex) {
        await this.ensureReady();
        const source = this.get(sourceId);
        if (!source)
            return undefined;
        if (!Number.isFinite(messageIndex) ||
            messageIndex < 0 ||
            messageIndex >= source.messages.length) {
            return undefined;
        }
        const messages = source.messages
            .slice(0, messageIndex + 1)
            .map(m => ({ ...m, timings: m.timings ? { ...m.timings } : undefined }));
        const userTurns = messages.filter(m => m.role === 'user').length;
        const toolTraces = (source.toolTraces ?? [])
            .filter(t => t.turn === undefined || t.turn < userTurns)
            .map(t => ({ ...t, id: (0, crypto_1.randomUUID)() }));
        const toolProtocol = (source.toolProtocol ?? [])
            .filter(entry => entry.turn < userTurns)
            .map(entry => ({
            ...entry,
            toolCalls: entry.toolCalls?.map(call => ({ ...call, function: { ...call.function } })),
        }));
        const lastUser = [...messages].reverse().find(m => m.role === 'user');
        const now = new Date().toISOString();
        const session = {
            id: (0, crypto_1.randomUUID)(),
            title: truncate(`Branch: ${source.title}`, 80),
            task: lastUser?.content ?? source.task,
            state: 'completed',
            messages,
            toolTraces,
            toolProtocol,
            checkpoints: [],
            rollingSummary: source.rollingSummary,
            stableFacts: source.stableFacts ? (0, stableFacts_1.normalizeFacts)(source.stableFacts) : undefined,
            workspaceFolder: source.workspaceFolder,
            createdAt: now,
            updatedAt: now,
            model: source.model,
            serverName: source.serverName,
            mode: source.mode,
        };
        const all = this.list();
        all.unshift(session);
        this.cache = all.slice(0, MAX_SESSIONS);
        await this.persistChanged(session.id, { rewriteIndex: true });
        await this.setActiveId(session.id);
        await (0, sessionWiki_1.getSessionWikiStore)().ensure(session.id, session.task);
        if (session.workspaceFolder) {
            await (0, transcriptLog_1.appendTranscript)(session.workspaceFolder, session.id, {
                type: 'forked_from',
                path: (0, transcriptLog_1.transcriptPath)(session.workspaceFolder, sourceId),
                at: now,
            });
        }
        return session;
    }
    async appendToolTrace(id, entry) {
        await this.ensureReady();
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session)
            return;
        session.toolTraces.push({
            ...entry,
            id: entry.id || (0, crypto_1.randomUUID)(),
            timestamp: new Date().toISOString(),
        });
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(id, { incremental: 'trace' });
    }
    async appendProtocol(id, entry) {
        await this.ensureReady();
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session)
            return;
        session.toolProtocol = session.toolProtocol ?? [];
        session.toolProtocol.push(entry);
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(id, { incremental: 'protocol' });
    }
    async createCheckpoint(id, reason, pendingToolCall, opts) {
        await this.ensureReady();
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session)
            return undefined;
        const checkpoint = {
            id: (0, crypto_1.randomUUID)(),
            reason,
            createdAt: new Date().toISOString(),
            messageCount: session.messages.length,
            toolTraceCount: session.toolTraces.length,
            rollingSummary: session.rollingSummary,
            pendingToolCall,
        };
        session.checkpoints.push(checkpoint);
        if (opts?.pause !== false && !reason.startsWith('approval:')) {
            session.state = 'paused';
        }
        else if (opts?.pause === true) {
            session.state = 'paused';
        }
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(id);
        return checkpoint;
    }
    async setRollingSummary(id, summary) {
        await this.ensureReady();
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session)
            return;
        session.rollingSummary = summary;
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(id);
    }
    async setStableFacts(id, facts) {
        await this.ensureReady();
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session)
            return;
        session.stableFacts = (0, stableFacts_1.normalizeFacts)(facts);
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(id);
        await (0, sessionWiki_1.getSessionWikiStore)().setStableFacts(id, session.stableFacts);
    }
    async updateState(id, state) {
        await this.ensureReady();
        const all = this.list();
        const session = all.find(s => s.id === id);
        if (!session)
            return;
        session.state = state;
        session.updatedAt = new Date().toISOString();
        this.cache = all;
        await this.persistChanged(id);
    }
    /**
     * Drop messages from `messageIndex` onward and tool traces for turns at/after
     * the user-turn count at that index. Used by Restore checkpoint.
     */
    async truncateFrom(id, messageIndex) {
        await this.ensureReady();
        const all = this.list();
        const idx = all.findIndex(s => s.id === id);
        if (idx < 0)
            return undefined;
        const session = all[idx];
        if (messageIndex < 0 || messageIndex >= session.messages.length)
            return session;
        const kept = session.messages.slice(0, messageIndex);
        const userTurnsKept = kept.filter(m => m.role === 'user').length;
        session.messages = kept;
        session.toolTraces = (session.toolTraces ?? []).filter(t => t.turn === undefined || t.turn < userTurnsKept);
        session.toolProtocol = (session.toolProtocol ?? []).filter(entry => entry.turn < userTurnsKept);
        session.updatedAt = new Date().toISOString();
        all.splice(idx, 1);
        all.unshift(session);
        this.cache = all;
        await this.persistChanged(session.id, { rewriteIndex: true });
        await (0, transcriptLog_1.appendTranscript)(session.workspaceFolder, session.id, {
            type: 'rewind',
            toMessageIndex: messageIndex,
            at: session.updatedAt,
        });
        return session;
    }
    async remove(id) {
        await this.ensureReady();
        const session = this.list().find(s => s.id === id);
        await this.keepProjectProgress(session);
        await (0, transcriptLog_1.removeTranscript)(session?.workspaceFolder, id);
        (0, stateDb_1.deleteSessionRows)(id);
        this.cache = this.list().filter(s => s.id !== id);
        await this.persistChanged(undefined, { rewriteIndex: true });
        try {
            await fs.rm((0, paths_1.sessionDir)(id), { recursive: true, force: true });
        }
        catch {
            /* ignore */
        }
        if (this.getActiveId() === id) {
            await this.setActiveId(null);
        }
    }
    async clear() {
        await this.ensureReady();
        const sessions = this.list();
        for (const session of sessions) {
            await this.keepProjectProgress(session);
            await (0, transcriptLog_1.removeTranscript)(session.workspaceFolder, session.id);
            (0, stateDb_1.deleteSessionRows)(session.id);
        }
        this.cache = [];
        await this.persistChanged(undefined, { rewriteIndex: true });
        await this.setActiveId(null);
        for (const session of sessions) {
            try {
                await fs.rm((0, paths_1.sessionDir)(session.id), { recursive: true, force: true });
            }
            catch {
                /* ignore */
            }
        }
    }
    /** Chat is disposable. The stop point stays in the workspace memory file. */
    async keepProjectProgress(session) {
        if (!session?.workspaceFolder)
            return;
        let plan = '';
        let blockers = '';
        try {
            const wiki = await (0, sessionWiki_1.getSessionWikiStore)().load(session.id);
            plan = wiki.workingMemory.plan.join('; ');
            blockers = wiki.workingMemory.blockers.join('; ');
        }
        catch {
            /* session wiki is optional */
        }
        const lastAssistant = [...session.messages].reverse().find(m => m.role === 'assistant' && m.content.trim());
        await (0, projectStatus_1.salvageSessionProgress)({
            workspaceFolder: session.workspaceFolder,
            task: session.task,
            rollingSummary: session.rollingSummary,
            lastAssistant: lastAssistant?.content,
            plan,
            blockers,
        });
    }
    async exportSession(id) {
        await this.ensureReady();
        const session = this.get(id);
        if (!session)
            return undefined;
        const uri = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(`CodeForge-session-${id.slice(0, 8)}.json`),
            filters: { JSON: ['json'] },
        });
        if (!uri)
            return undefined;
        await fs.writeFile(uri.fsPath, JSON.stringify(session, null, 2), 'utf8');
        return uri.fsPath;
    }
    async importSession(filePath) {
        await this.ensureReady();
        const raw = await fs.readFile(filePath, 'utf8');
        const parsed = normalizeSession(JSON.parse(raw));
        parsed.id = (0, crypto_1.randomUUID)();
        parsed.updatedAt = new Date().toISOString();
        parsed.workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        const all = this.list();
        all.unshift(parsed);
        this.cache = all.slice(0, MAX_SESSIONS);
        await this.persistChanged(parsed.id, { rewriteIndex: true });
        await this.setActiveId(parsed.id);
        return parsed;
    }
    async migrateFromGlobalState() {
        const indexPath = path.join((0, paths_1.sessionsDir)(), INDEX_FILE);
        try {
            await fs.access(indexPath);
            return; // disk already has data
        }
        catch {
            /* migrate */
        }
        let legacy = this.context.globalState.get(STORAGE_KEY);
        if (!legacy?.length) {
            const v1 = this.context.globalState.get(LEGACY_KEY);
            if (v1?.length) {
                legacy = v1.map(s => normalizeSession(s));
            }
        }
        if (legacy?.length) {
            this.cache = legacy.map(normalizeSession);
            await this.persistAllSessions(this.cache);
            await this.context.globalState.update(STORAGE_KEY, undefined);
            await this.context.globalState.update(LEGACY_KEY, undefined);
        }
    }
    async loadFromDisk() {
        try {
            await (0, stateDb_1.importJsonSessions)();
            this.cache = (0, stateDb_1.loadAllSessions)().map(normalizeSession);
            this.seenDataVersion = (0, stateDb_1.dataVersion)();
            this._onDidChange.fire();
        }
        catch (err) {
            this.cache = this.cache ?? [];
            throw err;
        }
    }
    /** Another window wrote the database. Skip while this process is mid-write. */
    reloadIfDbChanged() {
        if (this.writing || !this.cache)
            return;
        let version = this.seenDataVersion;
        try {
            version = (0, stateDb_1.dataVersion)();
        }
        catch {
            return;
        }
        if (version === this.seenDataVersion)
            return;
        try {
            this.cache = (0, stateDb_1.loadAllSessions)().map(normalizeSession);
            this.seenDataVersion = version;
        }
        catch {
            /* keep the cache we already have */
        }
    }
    enqueueWrite(task) {
        const run = this.writeQueue.then(task, task);
        this.writeQueue = run.catch(() => { });
        return run;
    }
    async atomicWrite(filePath, body) {
        const dir = path.dirname(filePath);
        await (0, paths_1.ensureDir)(dir);
        const tmp = path.join(dir, `${path.basename(filePath)}.${(0, crypto_1.randomUUID)()}.tmp`);
        await fs.writeFile(tmp, body, 'utf8');
        await fs.rename(tmp, filePath);
    }
    async writeSessionToDisk(session) {
        await (0, paths_1.ensureDir)((0, paths_1.sessionDir)(session.id));
        const file = path.join((0, paths_1.sessionDir)(session.id), 'session.json');
        await this.atomicWrite(file, JSON.stringify(normalizeSession(session), null, 2));
    }
    async writeIndexToDisk() {
        const ids = (this.cache ?? []).slice(0, MAX_SESSIONS).map(s => s.id);
        await this.atomicWrite(path.join((0, paths_1.sessionsDir)(), INDEX_FILE), JSON.stringify(ids, null, 2));
    }
    /** Write one session (and optionally refresh index.json). */
    async persistChanged(sessionId, opts) {
        await this.enqueueWrite(async () => {
            await (0, paths_1.ensureDir)((0, paths_1.sessionsDir)());
            this.writing = true;
            try {
                if (sessionId) {
                    const session = (this.cache ?? []).find(s => s.id === sessionId);
                    if (session) {
                        if (opts?.incremental === 'message') {
                            const message = session.messages[session.messages.length - 1];
                            if (message)
                                (0, stateDb_1.insertMessage)(session, message);
                        }
                        else if (opts?.incremental === 'trace') {
                            const trace = session.toolTraces[session.toolTraces.length - 1];
                            if (trace)
                                (0, stateDb_1.insertToolTrace)(session, trace);
                        }
                        else if (opts?.incremental === 'protocol') {
                            const entry = session.toolProtocol?.[session.toolProtocol.length - 1];
                            if (entry)
                                (0, stateDb_1.insertProtocol)(session, entry);
                        }
                        else {
                            (0, stateDb_1.replaceSession)(session);
                        }
                    }
                }
                if (opts?.rewriteIndex) {
                    await this.writeIndexToDisk();
                }
                this.seenDataVersion = (0, stateDb_1.dataVersion)();
                this._onDidChange.fire();
            }
            finally {
                this.writing = false;
            }
        });
    }
    /** Migration / full rewrite — every session file + index. */
    async persistAllSessions(sessions) {
        this.cache = sessions;
        await this.enqueueWrite(async () => {
            await (0, paths_1.ensureDir)((0, paths_1.sessionsDir)());
            this.writing = true;
            try {
                for (const session of sessions.slice(0, MAX_SESSIONS)) {
                    (0, stateDb_1.replaceSession)(session);
                }
                await this.writeIndexToDisk();
                this.seenDataVersion = (0, stateDb_1.dataVersion)();
                this._onDidChange.fire();
            }
            finally {
                this.writing = false;
            }
        });
    }
}
exports.SessionStore = SessionStore;
function normalizeSession(s) {
    return {
        ...s,
        toolTraces: s.toolTraces ?? [],
        toolProtocol: s.toolProtocol ?? [],
        checkpoints: s.checkpoints ?? [],
        messages: s.messages ?? [],
        stableFacts: s.stableFacts ? (0, stableFacts_1.normalizeFacts)(s.stableFacts) : undefined,
        goal: (0, sessionGoal_1.normalizeGoal)(s.goal),
        mode: parseSessionChatMode(s.mode),
    };
}
function truncate(text, max) {
    const oneLine = text.replace(/\s+/g, ' ').trim();
    return oneLine.length <= max ? oneLine : oneLine.slice(0, max - 1) + '…';
}
//# sourceMappingURL=sessionStore.js.map