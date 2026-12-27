"use strict";
/**
 * Local SQLite store (~/.CodeForge/ai/state.db) via node:sqlite.
 * Sessions, messages, file checkpoints, search and AI line hashes.
 * A missing database module fails the call; callers surface that in the log.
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
exports.stateDbPath = stateDbPath;
exports.stateDbEnabled = stateDbEnabled;
exports.getStateDb = getStateDb;
exports.closeStateDbForTests = closeStateDbForTests;
exports.dataVersion = dataVersion;
exports.replaceSession = replaceSession;
exports.insertMessage = insertMessage;
exports.insertProtocol = insertProtocol;
exports.insertToolTrace = insertToolTrace;
exports.messageRowId = messageRowId;
exports.loadAllSessions = loadAllSessions;
exports.deleteSessionRows = deleteSessionRows;
exports.importJsonSessions = importJsonSessions;
exports.setSessionTldr = setSessionTldr;
exports.searchSessions = searchSessions;
exports.putBlob = putBlob;
exports.readBlob = readBlob;
exports.upsertFileCheckpoint = upsertFileCheckpoint;
exports.listFileCheckpoints = listFileCheckpoints;
exports.markFileCheckpointsAccepted = markFileCheckpointsAccepted;
exports.deleteFileCheckpointsFromTurn = deleteFileCheckpointsFromTurn;
exports.recordPlanLink = recordPlanLink;
exports.listPlanLinks = listPlanLinks;
exports.recordAiLine = recordAiLine;
exports.hasAiLine = hasAiLine;
exports.saveScoredCommit = saveScoredCommit;
exports.sessionsInWorkspace = sessionsInWorkspace;
const crypto_1 = require("crypto");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const paths_1 = require("./paths");
const sessionContext_1 = require("./sessionContext");
const pool = new Map();
function stateDbPath() {
    return path.join((0, paths_1.homeRoot)(), 'ai', 'state.db');
}
function openModule() {
    // node:sqlite ships with Node 22.5+ and the CodeForge Electron build. No @types entry on Node 20.
    // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
    return require('node:sqlite');
}
/** Unit tests must set CODEFORGE_HOME or open a session home before touching the database. */
function stateDbEnabled() {
    return !process.env.JEST_WORKER_ID || (0, sessionContext_1.sessionHomeConfigured)();
}
function getStateDb() {
    if (!stateDbEnabled()) {
        throw new Error('state.db is disabled in unit tests unless CODEFORGE_HOME is set');
    }
    const file = stateDbPath();
    const existing = pool.get(file);
    if (existing)
        return existing;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const sqlite = openModule();
    const next = new sqlite.DatabaseSync(file);
    next.exec('PRAGMA journal_mode=WAL');
    next.exec('PRAGMA busy_timeout=5000');
    next.exec('PRAGMA foreign_keys=ON');
    migrate(next);
    pool.set(file, next);
    return next;
}
function closeStateDbForTests() {
    for (const db of pool.values()) {
        try {
            db.close();
        }
        catch { /* already closed */ }
    }
    pool.clear();
}
function dataVersion() {
    const row = getStateDb().prepare('PRAGMA data_version').get();
    return Number(row?.data_version ?? 0);
}
function migrate(database) {
    const row = database.prepare('PRAGMA user_version').get();
    let version = Number(row?.user_version ?? 0);
    if (version < 1) {
        database.exec(`
			CREATE TABLE IF NOT EXISTS sessions (
				id TEXT PRIMARY KEY,
				workspace TEXT,
				title TEXT NOT NULL,
				task TEXT NOT NULL,
				state TEXT NOT NULL,
				model TEXT,
				server TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL,
				rolling_summary TEXT,
				stable_facts TEXT,
				tldr TEXT
			);
			CREATE TABLE IF NOT EXISTS messages (
				session_id TEXT NOT NULL,
				idx INTEGER NOT NULL,
				role TEXT NOT NULL,
				content TEXT NOT NULL,
				reasoning TEXT,
				checkpoint TEXT,
				timings_json TEXT,
				ts TEXT NOT NULL,
				PRIMARY KEY (session_id, idx)
			);
			CREATE TABLE IF NOT EXISTS tool_traces (
				session_id TEXT NOT NULL,
				idx INTEGER NOT NULL,
				id TEXT NOT NULL,
				name TEXT NOT NULL,
				args TEXT NOT NULL,
				output TEXT NOT NULL,
				success INTEGER NOT NULL,
				error TEXT,
				duration_ms INTEGER NOT NULL,
				ts TEXT NOT NULL,
				turn INTEGER,
				PRIMARY KEY (session_id, idx)
			);
			CREATE TABLE IF NOT EXISTS session_checkpoints (
				session_id TEXT NOT NULL,
				id TEXT NOT NULL,
				reason TEXT NOT NULL,
				created_at TEXT NOT NULL,
				message_count INTEGER NOT NULL,
				tool_trace_count INTEGER NOT NULL,
				rolling_summary TEXT,
				pending_tool_call TEXT,
				PRIMARY KEY (session_id, id)
			);
			CREATE TABLE IF NOT EXISTS blobs (
				hash TEXT PRIMARY KEY,
				content TEXT NOT NULL,
				size INTEGER NOT NULL,
				created_at TEXT NOT NULL
			);
			CREATE TABLE IF NOT EXISTS json_imports (
				session_id TEXT PRIMARY KEY,
				json_mtime INTEGER NOT NULL
			);
		`);
        version = 1;
    }
    if (version < 2) {
        database.exec(`
			CREATE TABLE IF NOT EXISTS file_checkpoints (
				session_id TEXT NOT NULL,
				turn INTEGER NOT NULL,
				seq INTEGER NOT NULL,
				path TEXT NOT NULL,
				kind TEXT NOT NULL,
				blob_hash TEXT NOT NULL,
				after_hash TEXT,
				accepted INTEGER NOT NULL DEFAULT 0,
				PRIMARY KEY (session_id, turn, path)
			);
		`);
        version = 2;
    }
    if (version < 3) {
        database.exec(`
			CREATE VIRTUAL TABLE IF NOT EXISTS sessions_fts USING fts5(
				session_id UNINDEXED,
				title,
				task,
				tldr,
				body,
				tokenize = "unicode61 remove_diacritics 2",
				prefix = "2 3"
			);
		`);
        version = 3;
    }
    if (version < 4) {
        database.exec(`
			CREATE TABLE IF NOT EXISTS plan_links (
				plan_id TEXT NOT NULL,
				session_id TEXT NOT NULL,
				role TEXT NOT NULL,
				ts TEXT NOT NULL,
				PRIMARY KEY (plan_id, session_id, role)
			);
		`);
        version = 4;
    }
    if (version < 5) {
        database.exec(`
			CREATE TABLE IF NOT EXISTS ai_code_hashes (
				hash TEXT NOT NULL,
				path TEXT NOT NULL,
				session_id TEXT,
				model TEXT,
				ts TEXT NOT NULL
			);
			CREATE INDEX IF NOT EXISTS ai_code_hashes_hash ON ai_code_hashes(hash);
			CREATE TABLE IF NOT EXISTS scored_commits (
				sha TEXT PRIMARY KEY,
				lines_added INTEGER NOT NULL,
				ai_lines INTEGER NOT NULL,
				human_lines INTEGER NOT NULL,
				pct REAL NOT NULL,
				ts TEXT NOT NULL
			);
		`);
        version = 5;
    }
    if (version < 6) {
        database.exec(`
			ALTER TABLE messages ADD COLUMN attachments_json TEXT;
			ALTER TABLE messages ADD COLUMN llm_content TEXT;
		`);
        version = 6;
    }
    if (version < 7) {
        database.exec(`
			ALTER TABLE sessions ADD COLUMN goal_text TEXT;
			ALTER TABLE sessions ADD COLUMN goal_status TEXT;
		`);
        version = 7;
    }
    if (version < 8) {
        database.exec(`ALTER TABLE sessions ADD COLUMN chat_mode TEXT;`);
        version = 8;
    }
    if (version < 9) {
        database.exec(`
			CREATE TABLE IF NOT EXISTS tool_protocol (
				session_id TEXT NOT NULL,
				idx INTEGER NOT NULL,
				turn INTEGER NOT NULL,
				role TEXT NOT NULL,
				tool_call_id TEXT,
				name TEXT,
				content TEXT NOT NULL,
				tool_calls_json TEXT,
				PRIMARY KEY (session_id, idx)
			);
		`);
        version = 9;
    }
    database.exec(`PRAGMA user_version = ${version}`);
}
function str(row, key) {
    const v = row[key];
    return v == null ? '' : String(v);
}
function opt(row, key) {
    const v = row[key];
    return v == null || v === '' ? undefined : String(v);
}
function parseChatModeColumn(value) {
    if (value === 'ask' || value === 'plan' || value === 'explore' || value === 'agent')
        return value;
    return undefined;
}
function replaceSession(session) {
    const database = getStateDb();
    database.exec('BEGIN IMMEDIATE');
    try {
        upsertHeader(database, session);
        database.prepare('DELETE FROM messages WHERE session_id = ?').run(session.id);
        database.prepare('DELETE FROM tool_traces WHERE session_id = ?').run(session.id);
        database.prepare('DELETE FROM tool_protocol WHERE session_id = ?').run(session.id);
        database.prepare('DELETE FROM session_checkpoints WHERE session_id = ?').run(session.id);
        session.messages.forEach((message, idx) => insertMessageRow(database, session.id, idx, message));
        session.toolTraces.forEach((trace, idx) => insertTraceRow(database, session.id, idx, trace));
        (session.toolProtocol ?? []).forEach((entry, idx) => insertProtocolRow(database, session.id, idx, entry));
        for (const checkpoint of session.checkpoints)
            insertCheckpointRow(database, session.id, checkpoint);
        refreshFts(database, session.id);
        database.exec('COMMIT');
    }
    catch (err) {
        try {
            database.exec('ROLLBACK');
        }
        catch { /* already closed */ }
        throw err;
    }
}
function upsertHeader(database, session) {
    database.prepare(`INSERT INTO sessions (id, workspace, title, task, state, model, server, created_at, updated_at, rolling_summary, stable_facts, tldr, goal_text, goal_status, chat_mode)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET
		   workspace=excluded.workspace, title=excluded.title, task=excluded.task, state=excluded.state,
		   model=excluded.model, server=excluded.server, updated_at=excluded.updated_at,
		   rolling_summary=excluded.rolling_summary, stable_facts=excluded.stable_facts,
		   tldr=coalesce(excluded.tldr, sessions.tldr),
		   goal_text=excluded.goal_text, goal_status=excluded.goal_status,
		   chat_mode=excluded.chat_mode`).run(session.id, session.workspaceFolder ?? null, session.title, session.task, session.state, session.model ?? null, session.serverName ?? null, session.createdAt, session.updatedAt, session.rollingSummary ?? null, session.stableFacts ? JSON.stringify(session.stableFacts) : null, session.tldr ?? null, session.goal?.text ?? null, session.goal?.status ?? null, session.mode ?? null);
}
function insertMessageRow(database, sessionId, idx, message) {
    database.prepare(`INSERT INTO messages (session_id, idx, role, content, reasoning, checkpoint, timings_json, ts, attachments_json, llm_content)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(sessionId, idx, message.role, message.content, message.reasoning ?? null, message.checkpoint ?? null, message.timings ? JSON.stringify(message.timings) : null, message.timestamp, message.attachments?.length ? JSON.stringify(message.attachments) : null, message.llmContent ?? null);
}
function insertTraceRow(database, sessionId, idx, trace) {
    database.prepare(`INSERT INTO tool_traces (session_id, idx, id, name, args, output, success, error, duration_ms, ts, turn)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(sessionId, idx, trace.id, trace.name, JSON.stringify(trace.arguments ?? {}), trace.output ?? '', trace.success ? 1 : 0, trace.error ?? null, trace.durationMs ?? 0, trace.timestamp, trace.turn ?? null);
}
function insertProtocolRow(database, sessionId, idx, entry) {
    database.prepare(`INSERT INTO tool_protocol (session_id, idx, turn, role, tool_call_id, name, content, tool_calls_json)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(sessionId, idx, entry.turn, entry.role, entry.toolCallId ?? null, entry.name ?? null, entry.content ?? '', entry.toolCalls?.length ? JSON.stringify(entry.toolCalls) : null);
}
function insertCheckpointRow(database, sessionId, checkpoint) {
    database.prepare(`INSERT INTO session_checkpoints (session_id, id, reason, created_at, message_count, tool_trace_count, rolling_summary, pending_tool_call)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(sessionId, checkpoint.id, checkpoint.reason, checkpoint.createdAt, checkpoint.messageCount, checkpoint.toolTraceCount, checkpoint.rollingSummary ?? null, checkpoint.pendingToolCall ? JSON.stringify(checkpoint.pendingToolCall) : null);
}
function refreshFts(database, sessionId) {
    database.prepare('DELETE FROM sessions_fts WHERE session_id = ?').run(sessionId);
    database.prepare(`INSERT INTO sessions_fts (session_id, title, task, tldr, body)
		 SELECT s.id, s.title, s.task, coalesce(s.tldr, ''),
		        coalesce((SELECT group_concat(content, char(10)) FROM messages m WHERE m.session_id = s.id), '')
		 FROM sessions s WHERE s.id = ?`).run(sessionId);
}
/** Insert one message. idx is assigned inside the transaction. Returns that idx. */
function insertMessage(session, message) {
    const database = getStateDb();
    database.exec('BEGIN IMMEDIATE');
    try {
        upsertHeader(database, session);
        const row = database.prepare('SELECT coalesce(max(idx), -1) + 1 AS idx FROM messages WHERE session_id = ?').get(session.id);
        const idx = Number(row?.idx ?? 0);
        insertMessageRow(database, session.id, idx, message);
        refreshFts(database, session.id);
        database.exec('COMMIT');
        return idx;
    }
    catch (err) {
        try {
            database.exec('ROLLBACK');
        }
        catch { /* already closed */ }
        throw err;
    }
}
function insertProtocol(session, entry) {
    const database = getStateDb();
    database.exec('BEGIN IMMEDIATE');
    try {
        upsertHeader(database, session);
        const row = database.prepare('SELECT coalesce(max(idx), -1) + 1 AS idx FROM tool_protocol WHERE session_id = ?').get(session.id);
        const idx = Number(row?.idx ?? 0);
        insertProtocolRow(database, session.id, idx, entry);
        database.exec('COMMIT');
        return idx;
    }
    catch (err) {
        try {
            database.exec('ROLLBACK');
        }
        catch { /* already closed */ }
        throw err;
    }
}
function insertToolTrace(session, trace) {
    const database = getStateDb();
    database.exec('BEGIN IMMEDIATE');
    try {
        upsertHeader(database, session);
        const row = database.prepare('SELECT coalesce(max(idx), -1) + 1 AS idx FROM tool_traces WHERE session_id = ?').get(session.id);
        const idx = Number(row?.idx ?? 0);
        insertTraceRow(database, session.id, idx, trace);
        database.exec('COMMIT');
        return idx;
    }
    catch (err) {
        try {
            database.exec('ROLLBACK');
        }
        catch { /* already closed */ }
        throw err;
    }
}
function messageRowId(sessionId, idx) {
    const row = getStateDb().prepare('SELECT rowid AS rowid FROM messages WHERE session_id = ? AND idx = ?').get(sessionId, idx);
    return row ? Number(row.rowid) : undefined;
}
function loadAllSessions() {
    const database = getStateDb();
    const headers = database.prepare('SELECT * FROM sessions ORDER BY updated_at DESC LIMIT 100').all();
    return headers.map(header => hydrate(database, header));
}
function hydrate(database, header) {
    const id = str(header, 'id');
    const messages = database.prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY idx').all(id).map(rowToMessage);
    const toolTraces = database.prepare('SELECT * FROM tool_traces WHERE session_id = ? ORDER BY idx').all(id).map(rowToTrace);
    const toolProtocol = database.prepare('SELECT * FROM tool_protocol WHERE session_id = ? ORDER BY idx').all(id).map(rowToProtocol);
    const checkpoints = database.prepare('SELECT * FROM session_checkpoints WHERE session_id = ? ORDER BY created_at').all(id).map(rowToCheckpoint);
    let stableFacts;
    const factsRaw = opt(header, 'stable_facts');
    if (factsRaw) {
        try {
            stableFacts = JSON.parse(factsRaw);
        }
        catch {
            stableFacts = undefined;
        }
    }
    return {
        id,
        title: str(header, 'title'),
        task: str(header, 'task'),
        state: str(header, 'state'),
        messages,
        toolTraces,
        toolProtocol,
        checkpoints,
        rollingSummary: opt(header, 'rolling_summary'),
        stableFacts,
        workspaceFolder: opt(header, 'workspace'),
        createdAt: str(header, 'created_at'),
        updatedAt: str(header, 'updated_at'),
        model: opt(header, 'model'),
        serverName: opt(header, 'server'),
        tldr: opt(header, 'tldr'),
        mode: parseChatModeColumn(opt(header, 'chat_mode')),
        goal: opt(header, 'goal_text')
            ? {
                text: String(opt(header, 'goal_text')),
                status: opt(header, 'goal_status') === 'done'
                    ? 'done'
                    : opt(header, 'goal_status') === 'blocked'
                        ? 'blocked'
                        : 'open',
            }
            : undefined,
    };
}
function rowToMessage(row) {
    const message = {
        role: str(row, 'role') === 'assistant' ? 'assistant' : 'user',
        content: str(row, 'content'),
        timestamp: str(row, 'ts'),
    };
    const reasoning = opt(row, 'reasoning');
    if (reasoning)
        message.reasoning = reasoning;
    const checkpoint = opt(row, 'checkpoint');
    if (checkpoint)
        message.checkpoint = checkpoint;
    const timings = opt(row, 'timings_json');
    if (timings) {
        try {
            message.timings = JSON.parse(timings);
        }
        catch { /* drop bad timings */ }
    }
    const attachments = opt(row, 'attachments_json');
    if (attachments) {
        try {
            message.attachments = JSON.parse(attachments);
        }
        catch { /* drop bad chips */ }
    }
    const llmContent = opt(row, 'llm_content');
    if (llmContent)
        message.llmContent = llmContent;
    return message;
}
function rowToTrace(row) {
    let args = {};
    try {
        args = JSON.parse(str(row, 'args'));
    }
    catch {
        args = {};
    }
    const turn = row.turn;
    return {
        id: str(row, 'id'),
        name: str(row, 'name'),
        arguments: args,
        output: str(row, 'output'),
        success: Number(row.success) === 1,
        error: opt(row, 'error'),
        durationMs: Number(row.duration_ms ?? 0),
        timestamp: str(row, 'ts'),
        turn: turn == null ? undefined : Number(turn),
    };
}
function rowToProtocol(row) {
    const role = str(row, 'role') === 'tool' ? 'tool' : 'assistant';
    const entry = {
        turn: Number(row.turn ?? 0),
        role,
        content: str(row, 'content'),
    };
    const toolCallId = opt(row, 'tool_call_id');
    if (toolCallId)
        entry.toolCallId = toolCallId;
    const name = opt(row, 'name');
    if (name)
        entry.name = name;
    const rawCalls = opt(row, 'tool_calls_json');
    if (rawCalls) {
        try {
            entry.toolCalls = JSON.parse(rawCalls);
        }
        catch {
            entry.toolCalls = undefined;
        }
    }
    return entry;
}
function rowToCheckpoint(row) {
    let pending;
    const raw = opt(row, 'pending_tool_call');
    if (raw) {
        try {
            pending = JSON.parse(raw);
        }
        catch {
            pending = undefined;
        }
    }
    return {
        id: str(row, 'id'),
        reason: str(row, 'reason'),
        createdAt: str(row, 'created_at'),
        messageCount: Number(row.message_count ?? 0),
        toolTraceCount: Number(row.tool_trace_count ?? 0),
        rollingSummary: opt(row, 'rolling_summary'),
        pendingToolCall: pending,
    };
}
function deleteSessionRows(sessionId) {
    const database = getStateDb();
    database.exec('BEGIN IMMEDIATE');
    try {
        for (const table of ['messages', 'tool_traces', 'tool_protocol', 'session_checkpoints', 'file_checkpoints', 'plan_links']) {
            const column = table === 'plan_links' ? 'session_id' : 'session_id';
            database.prepare(`DELETE FROM ${table} WHERE ${column} = ?`).run(sessionId);
        }
        database.prepare('DELETE FROM sessions_fts WHERE session_id = ?').run(sessionId);
        database.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
        database.prepare('DELETE FROM json_imports WHERE session_id = ?').run(sessionId);
        gcBlobs(database);
        database.exec('COMMIT');
    }
    catch (err) {
        try {
            database.exec('ROLLBACK');
        }
        catch { /* already closed */ }
        throw err;
    }
}
function gcBlobs(database) {
    database.exec(`DELETE FROM blobs WHERE hash NOT IN (SELECT blob_hash FROM file_checkpoints WHERE blob_hash IS NOT NULL)`);
}
async function importJsonSessions() {
    const dir = path.join((0, paths_1.homeRoot)(), 'ai', 'sessions');
    let ids = [];
    try {
        const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
        if (Array.isArray(index))
            ids = index;
    }
    catch {
        ids = [];
    }
    try {
        const extra = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
        for (const id of extra)
            if (!ids.includes(id))
                ids.push(id);
    }
    catch {
        /* no session dir yet */
    }
    let imported = 0;
    for (const id of ids) {
        const file = path.join((0, paths_1.sessionDir)(id), 'session.json');
        if (!fs.existsSync(file))
            continue;
        const mtime = Math.floor(fs.statSync(file).mtimeMs);
        const prev = getStateDb().prepare('SELECT json_mtime FROM json_imports WHERE session_id = ?').get(id);
        if (prev && Number(prev.json_mtime) >= mtime)
            continue;
        try {
            const session = JSON.parse(fs.readFileSync(file, 'utf8'));
            if (!session?.id)
                continue;
            replaceSession(session);
            getStateDb().prepare('INSERT INTO json_imports (session_id, json_mtime) VALUES (?, ?) ON CONFLICT(session_id) DO UPDATE SET json_mtime = excluded.json_mtime').run(session.id, mtime);
            imported++;
        }
        catch {
            /* leave the JSON; the next launch retries */
        }
    }
    await (0, paths_1.ensureDir)(dir);
    return imported;
}
function setSessionTldr(sessionId, tldr) {
    const database = getStateDb();
    database.prepare('UPDATE sessions SET tldr = ? WHERE id = ?').run(tldr, sessionId);
    refreshFts(database, sessionId);
}
function searchSessions(query, workspace, limit = 8) {
    const match = ftsQuery(query);
    if (!match)
        return [];
    const database = getStateDb();
    let rows = [];
    try {
        rows = database.prepare(`SELECT s.id AS session_id, s.title AS title, s.updated_at AS updated_at, s.workspace AS workspace,
			        snippet(sessions_fts, 4, '', '', '…', 16) AS snip
			 FROM sessions_fts
			 JOIN sessions s ON s.id = sessions_fts.session_id
			 WHERE sessions_fts MATCH ?
			 ORDER BY s.updated_at DESC
			 LIMIT ?`).all(match, Math.max(limit * 4, limit));
    }
    catch {
        return [];
    }
    const hits = [];
    for (const row of rows) {
        const ws = opt(row, 'workspace');
        if (workspace && ws && path.resolve(ws) !== path.resolve(workspace))
            continue;
        const sessionId = str(row, 'session_id');
        hits.push({
            sessionId,
            title: str(row, 'title'),
            updatedAt: str(row, 'updated_at'),
            snippet: str(row, 'snip'),
            transcript: ws
                ? path.join((0, paths_1.homeRoot)(), 'projects', (0, paths_1.workspaceHash)(ws), 'transcripts', `${sessionId}.jsonl`)
                : '',
        });
        if (hits.length >= limit)
            break;
    }
    return hits;
}
function ftsQuery(query) {
    const tokens = query
        .trim()
        .split(/\s+/)
        .map(token => token.replace(/["*^]/g, ''))
        .filter(token => token.length > 0)
        .map(token => `"${token}"*`);
    return tokens.join(' ');
}
function putBlob(content) {
    const hash = (0, crypto_1.createHash)('sha256').update(content).digest('hex');
    getStateDb().prepare('INSERT INTO blobs (hash, content, size, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(hash) DO NOTHING').run(hash, content, content.length, new Date().toISOString());
    return hash;
}
function readBlob(hash) {
    const row = getStateDb().prepare('SELECT content FROM blobs WHERE hash = ?').get(hash);
    return row ? str(row, 'content') : undefined;
}
function upsertFileCheckpoint(row) {
    getStateDb().prepare(`INSERT INTO file_checkpoints (session_id, turn, seq, path, kind, blob_hash, after_hash, accepted)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(session_id, turn, path) DO UPDATE SET
		   seq=excluded.seq, kind=excluded.kind, blob_hash=excluded.blob_hash,
		   after_hash=excluded.after_hash, accepted=excluded.accepted`).run(row.sessionId, row.turn, row.seq, row.path, row.kind, row.blobHash, row.afterHash ?? null, row.accepted ? 1 : 0);
}
function listFileCheckpoints(sessionId) {
    return getStateDb().prepare('SELECT * FROM file_checkpoints WHERE session_id = ? ORDER BY seq').all(sessionId).map(row => ({
        sessionId,
        turn: Number(row.turn),
        seq: Number(row.seq),
        path: str(row, 'path'),
        kind: str(row, 'kind'),
        blobHash: str(row, 'blob_hash'),
        afterHash: opt(row, 'after_hash'),
        accepted: Number(row.accepted) === 1,
    }));
}
function markFileCheckpointsAccepted(sessionId, fromTurn) {
    getStateDb().prepare('UPDATE file_checkpoints SET accepted = 1 WHERE session_id = ? AND turn = ?').run(sessionId, fromTurn);
}
function deleteFileCheckpointsFromTurn(sessionId, fromTurn) {
    const database = getStateDb();
    database.prepare('DELETE FROM file_checkpoints WHERE session_id = ? AND turn >= ?').run(sessionId, fromTurn);
    gcBlobs(database);
}
function recordPlanLink(planId, sessionId, role) {
    getStateDb().prepare(`INSERT INTO plan_links (plan_id, session_id, role, ts) VALUES (?, ?, ?, ?)
		 ON CONFLICT(plan_id, session_id, role) DO UPDATE SET ts = excluded.ts`).run(planId, sessionId, role, new Date().toISOString());
}
function listPlanLinks(planId) {
    return getStateDb().prepare('SELECT * FROM plan_links WHERE plan_id = ?').all(planId).map(row => ({
        sessionId: str(row, 'session_id'),
        role: str(row, 'role'),
        ts: str(row, 'ts'),
    }));
}
function recordAiLine(hash, filePath, sessionId, model) {
    getStateDb().prepare('INSERT INTO ai_code_hashes (hash, path, session_id, model, ts) VALUES (?, ?, ?, ?, ?)').run(hash, filePath, sessionId ?? null, model ?? null, new Date().toISOString());
}
function hasAiLine(hash) {
    const row = getStateDb().prepare('SELECT 1 AS hit FROM ai_code_hashes WHERE hash = ? LIMIT 1').get(hash);
    return Boolean(row);
}
function saveScoredCommit(row) {
    getStateDb().prepare(`INSERT INTO scored_commits (sha, lines_added, ai_lines, human_lines, pct, ts) VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT(sha) DO UPDATE SET lines_added=excluded.lines_added, ai_lines=excluded.ai_lines, human_lines=excluded.human_lines, pct=excluded.pct, ts=excluded.ts`).run(row.sha, row.linesAdded, row.aiLines, row.humanLines, row.pct, new Date().toISOString());
}
function sessionsInWorkspace(workspace) {
    if (!workspace) {
        const row = getStateDb().prepare('SELECT count(*) AS n FROM sessions').get();
        return Number(row?.n ?? 0);
    }
    const row = getStateDb().prepare('SELECT count(*) AS n FROM sessions WHERE workspace = ?').get(workspace);
    return Number(row?.n ?? 0);
}
//# sourceMappingURL=stateDb.js.map