/**
 * Tracks agent file edits per session/turn so the chat can Undo All, Review, and Restore checkpoint.
 * Shell-side edits are not recorded.
 */
import type * as vscode from 'vscode';
export interface JournalFileEntry {
    /** Workspace-relative path (forward slashes). */
    path: string;
    /** Capture order across every journal in the process. A revert uses the earliest capture of a path. */
    seq: number;
    /** Content before first write in this turn; null when the file was created. */
    originalContent: string | null;
    turn: number;
    sessionId: string;
    kind: 'create' | 'modify' | 'delete';
}
export interface JournalSummary {
    files: number;
    added: number;
    removed: number;
    paths: string[];
}
type ReadRaw = (filePath: string) => Promise<string | undefined>;
type WriteRaw = (filePath: string, content: string) => Promise<void>;
type DeleteRaw = (filePath: string) => Promise<void>;
/**
 * Where a run writes its captures. A run records with its own session and turn, so two runs
 * can write into one journal without sharing the view's context.
 */
export interface EditRecorder {
    recordBeforeWrite(filePath: string, readRaw: ReadRaw, opts?: {
        deleting?: boolean;
    }): Promise<void>;
    rememberWritten(filePath: string, content: string): void;
}
export declare class EditJournal {
    private entries;
    /** The session the panel is showing: listPending, accept, revertPath and summary read it. */
    private sessionId;
    private model;
    private turn;
    /** Per session: turns whose pending bar has been accepted (implicit accept on next send). */
    private acceptedTurns;
    /** Per session: paths accepted individually (other files in the same turn stay pending). */
    private acceptedPaths;
    private readonly _emitter;
    /** Same call shape as vscode.Event: (listener) => Disposable. */
    readonly onDidChange: (listener: () => void) => {
        dispose: () => void;
    };
    private fireChange;
    setContext(sessionId: string, turn: number): void;
    setAttributionModel(model: string | undefined): void;
    getTurn(): number;
    getSessionId(): string | null;
    /**
     * Drops one session's captures (or the viewed session's when no id is given, or all of them
     * when no session is viewed). Other sessions in the journal are left alone.
     */
    clearSession(sessionId?: string): void;
    /**
     * Recorder for one run: its captures are stored under `sessionId` and `turn`, whatever the
     * panel is showing. Used by the run's bridge so parallel runs do not share context.
     */
    recorder(sessionId: string, turn: number): EditRecorder;
    /**
     * Capture original content once per path per turn, before the write/edit/delete. Records under
     * the panel's session and turn; runs use `recorder()` instead.
     */
    recordBeforeWrite(filePath: string, readRaw: ReadRaw, opts?: {
        deleting?: boolean;
    }): Promise<void>;
    private recordFor;
    /** Hash of the bytes the agent wrote, so a later restore can see user edits. */
    rememberWritten(filePath: string, content: string): void;
    private rememberFor;
    private turnAccepted;
    private pathAccepted;
    private markTurnAccepted;
    private markPathAccepted;
    /**
     * Reload captures after the IDE restarts. In-memory entries for this session are replaced.
     */
    hydrate(sessionId: string): void;
    /** Paths whose current bytes are not the bytes the agent wrote. */
    divergedPaths(readRaw: ReadRaw): Promise<string[]>;
    private persistEntry;
    /** Paths this journal recorded (any state), in first-capture order. */
    recordedPaths(): string[];
    /**
     * Take the entries of a finished sub-run into the journal of `sessionId`, the parent run's
     * session. It is passed explicitly: the panel may be showing another session by now. A path
     * this journal already holds for the same turn keeps its earlier original: that capture is
     * older than the sub-run's.
     */
    absorb(child: EditJournal, sessionId: string | null | undefined): void;
    /**
     * Undo sub-runs that conflict or failed. Each path goes back to the original of the earliest
     * capture among the given journals: a capture made before any of them wrote the path. Those
     * journals are emptied; nothing merges from them.
     */
    static revertSubRuns(journals: EditJournal[], ops: {
        write: WriteRaw;
        delete: DeleteRaw;
    }): Promise<number>;
    /** Pending = turns not yet accepted, for the current session. */
    listPending(): JournalFileEntry[];
    listFromTurn(fromTurn: number): JournalFileEntry[];
    getOriginal(relPath: string, turn?: number): string | null | undefined;
    summary(readRaw: ReadRaw): Promise<JournalSummary>;
    /** Mark all current pending turns as accepted (hides the bar). */
    accept(): void;
    /** Accept pending edits for one path (other pending files stay reviewable). */
    acceptPath(relPath: string): void;
    /** Revert a single pending path to its first captured original this session. */
    revertPath(relPath: string, ops: {
        write: WriteRaw;
        delete: DeleteRaw;
    }): Promise<boolean>;
    /**
     * Revert all edits from `fromTurn` onward (inclusive), newest first.
     * Removes those journal entries afterward.
     */
    revertTurns(fromTurn: number, ops: {
        write: WriteRaw;
        delete: DeleteRaw;
        readRaw: ReadRaw;
    }): Promise<number>;
    undoAllPending(ops: {
        write: WriteRaw;
        delete: DeleteRaw;
        readRaw: ReadRaw;
    }): Promise<number>;
}
export declare class OriginalContentProvider implements vscode.TextDocumentContentProvider {
    private readonly journal;
    private readonly _onDidChange;
    readonly onDidChange: vscode.Event<vscode.Uri>;
    constructor(journal: EditJournal);
    provideTextDocumentContent(uri: vscode.Uri): string;
    static uriFor(relPath: string): vscode.Uri;
    static get scheme(): string;
}
export declare function getEditJournal(): EditJournal;
/** A journal for one sub-run. It records under its own session key until the parent absorbs it. */
export declare function createSubRunJournal(key: string, turn: number): EditJournal;
export declare function initEditJournal(): EditJournal;
/** Absolute or relative path → workspace-relative for diffs. */
export declare function toWorkspaceRel(filePath: string): string;
export declare function absFromRel(relPath: string): string;
export {};
