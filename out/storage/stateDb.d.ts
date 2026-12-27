/**
 * Local SQLite store (~/.CodeForge/ai/state.db) via node:sqlite.
 * Sessions, messages, file checkpoints, search and AI line hashes.
 * A missing database module fails the call; callers surface that in the log.
 */
import type { ChatSession, ProtocolEntry, SessionMessage, ToolTraceEntry } from '../sessions/sessionStore';
type SqlStatement = {
    run: (...args: unknown[]) => {
        changes: number;
        lastInsertRowid: number | bigint;
    };
    get: (...args: unknown[]) => Record<string, unknown> | undefined;
    all: (...args: unknown[]) => Array<Record<string, unknown>>;
};
type SqlDatabase = {
    exec: (sql: string) => void;
    prepare: (sql: string) => SqlStatement;
    close: () => void;
};
export declare function stateDbPath(): string;
/** Unit tests must set CODEFORGE_HOME or open a session home before touching the database. */
export declare function stateDbEnabled(): boolean;
export declare function getStateDb(): SqlDatabase;
export declare function closeStateDbForTests(): void;
export declare function dataVersion(): number;
export declare function replaceSession(session: ChatSession): void;
/** Insert one message. idx is assigned inside the transaction. Returns that idx. */
export declare function insertMessage(session: ChatSession, message: SessionMessage): number;
export declare function insertProtocol(session: ChatSession, entry: ProtocolEntry): number;
export declare function insertToolTrace(session: ChatSession, trace: ToolTraceEntry): number;
export declare function messageRowId(sessionId: string, idx: number): number | undefined;
export declare function loadAllSessions(): ChatSession[];
export declare function deleteSessionRows(sessionId: string): void;
export declare function importJsonSessions(): Promise<number>;
export declare function setSessionTldr(sessionId: string, tldr: string): void;
export interface HistoryHit {
    sessionId: string;
    title: string;
    updatedAt: string;
    snippet: string;
    transcript: string;
}
export declare function searchSessions(query: string, workspace: string | undefined, limit?: number): HistoryHit[];
export declare function putBlob(content: string): string;
export declare function readBlob(hash: string): string | undefined;
export interface FileCheckpointRow {
    sessionId: string;
    turn: number;
    seq: number;
    path: string;
    kind: 'create' | 'modify' | 'delete';
    blobHash: string;
    afterHash?: string;
    accepted: boolean;
}
export declare function upsertFileCheckpoint(row: FileCheckpointRow): void;
export declare function listFileCheckpoints(sessionId: string): FileCheckpointRow[];
export declare function markFileCheckpointsAccepted(sessionId: string, fromTurn: number): void;
export declare function deleteFileCheckpointsFromTurn(sessionId: string, fromTurn: number): void;
export declare function recordPlanLink(planId: string, sessionId: string, role: 'created' | 'edited' | 'referenced' | 'built'): void;
export declare function listPlanLinks(planId: string): Array<{
    sessionId: string;
    role: string;
    ts: string;
}>;
export declare function recordAiLine(hash: string, filePath: string, sessionId: string | undefined, model: string | undefined): void;
export declare function hasAiLine(hash: string): boolean;
export declare function saveScoredCommit(row: {
    sha: string;
    linesAdded: number;
    aiLines: number;
    humanLines: number;
    pct: number;
}): void;
export declare function sessionsInWorkspace(workspace: string | undefined): number;
export {};
