/**
 * Project handoff — written every turn by the harness (or via update_status), read on the next turn.
 * Lives under {workspace}/.CodeForge/memory/; sessions do not own it.
 */
export declare const STATUS_FILENAME = "status.json";
export declare const STATUS_MD_FILENAME = "status.md";
export declare const HISTORY_MAX = 20;
export declare const DIGEST_MAX = 2000;
export type StatusSource = 'model' | 'harness';
export type StatusOutcome = 'done' | 'blocked' | 'max-steps' | 'cancelled' | 'error' | 'stuck';
export interface StatusRepoSnapshot {
    head: string;
    branch: string;
    dirty: string[];
}
export interface StatusRef {
    path: string;
    why: string;
}
export interface StatusEntry {
    updatedAt: string;
    source: StatusSource;
    objective: string;
    stoppedAt: string;
    next: string;
    blockers: string;
    files: string[];
    outcome: StatusOutcome;
    repo?: StatusRepoSnapshot;
    refs?: StatusRef[];
    /** Chat that wrote this entry. Missing on files saved before session isolation. */
    sessionId?: string;
}
export interface ProjectStatusFile {
    version: 2;
    current: StatusEntry;
    history: StatusEntry[];
    digest: string;
}
/** Flat v1 shape still accepted on load. */
export interface ProjectStatus {
    updatedAt: string;
    objective: string;
    stoppedAt: string;
    next: string;
    blockers: string;
    files: string[];
}
export declare function emptyStatusPrompt(): string;
export declare function normalizeEntry(input: Partial<StatusEntry> & {
    objective?: string;
    stoppedAt?: string;
}): StatusEntry;
/** Promote flat v1 / partial objects into a v2 file. */
export declare function normalizeStatusFile(data: unknown): ProjectStatusFile | null;
/** Flat view used by older callers (salvage, simple tests). */
export declare function normalizeStatus(input: {
    objective?: string;
    stoppedAt?: string;
    next?: string;
    blockers?: string;
    files?: string[];
    updatedAt?: string;
}): ProjectStatus;
export declare function buildDigest(opts: {
    rollingSummary?: string;
    entries: StatusEntry[];
}): string;
export declare function statusBelongsToSession(entry: Pick<StatusEntry, 'sessionId'>, sessionId?: string | null): boolean;
export declare function formatStatusForPrompt(file: ProjectStatusFile, opts?: {
    liveRepo?: StatusRepoSnapshot | null;
    sessionId?: string | null;
    statusQuestion?: boolean;
}): string;
export declare function stalenessLine(saved?: StatusRepoSnapshot, live?: StatusRepoSnapshot | null): string;
export declare function formatStatusMarkdown(file: ProjectStatusFile): string;
/**
 * Formerly blocked the final chat reply until update_status ran (extra LLM round).
 * Always false now — reply first; harness finishTurn writes the stop point afterward.
 */
export declare function shouldRequireStatusUpdate(_opts: {
    isolated?: boolean;
    alreadyUpdated: boolean;
    nudges: number;
}): boolean;
export declare function shouldWriteHandoff(opts: {
    isolated?: boolean;
    depth?: number;
}): boolean;
export declare function loadProjectStatus(workspaceRoot?: string): Promise<ProjectStatusFile | null>;
/** Flat current for callers that only need objective/stoppedAt (salvage). */
export declare function loadProjectStatusFlat(workspaceRoot?: string): Promise<ProjectStatus | null>;
export interface AppendStatusInput {
    objective?: string;
    stoppedAt?: string;
    next?: string;
    blockers?: string;
    files?: string[];
    source?: StatusSource;
    outcome?: StatusOutcome;
    repo?: StatusRepoSnapshot;
    refs?: StatusRef[];
    rollingSummary?: string;
    sessionId?: string;
    /** When true and model already wrote this turn, only merge outcome/files onto current. */
    mergeOntoCurrent?: boolean;
}
/**
 * Append a handoff entry (or merge onto current). Serialised per process; atomic rename.
 */
export declare function appendProjectStatus(workspaceRoot: string | undefined, input: AppendStatusInput): Promise<ProjectStatusFile>;
/**
 * Paths a model may store on update_status. A path stays when this turn touched it
 * (read, list, or write) or it exists inside the workspace. Absolute paths, `..`
 * escapes, and names that are neither touched nor on disk are dropped.
 */
export declare function retainStatusFiles(workspaceRoot: string | undefined, files: string[], touched?: Iterable<string>): Promise<string[]>;
/** Convenience: model update_status → append as model source. */
export declare function saveProjectStatus(workspaceRoot: string | undefined, input: {
    objective?: string;
    stoppedAt?: string;
    next?: string;
    blockers?: string;
    files?: string[];
    outcome?: StatusOutcome;
    repo?: StatusRepoSnapshot;
    refs?: StatusRef[];
    rollingSummary?: string;
    sessionId?: string;
}): Promise<StatusEntry>;
/**
 * Mechanical handoff when the model did not call update_status (or to merge outcome/files).
 */
export declare function buildHarnessEntry(input: {
    task: string;
    actionsSummary: string;
    reviewLog?: string;
    files: string[];
    openErrors?: string[];
    outcome: StatusOutcome;
    blockedReason?: string;
    repo?: StatusRepoSnapshot;
    refs?: StatusRef[];
    sessionId?: string;
}): StatusEntry;
export declare function finishTurn(opts: {
    workspaceRoot?: string;
    isolated?: boolean;
    depth?: number;
    task: string;
    modelUpdated: boolean;
    modelEntry?: Partial<StatusEntry>;
    actionsSummary: string;
    reviewLog?: string;
    files: string[];
    openErrors?: string[];
    outcome: StatusOutcome;
    blockedReason?: string;
    repo?: StatusRepoSnapshot;
    refs?: StatusRef[];
    rollingSummary?: string;
    sessionId?: string | null;
}): Promise<'skipped' | 'written' | 'merged'>;
/**
 * Session delete removes the chat only. If the project file has no stop point yet,
 * copy the session's last progress into the workspace file first.
 */
export declare function salvageSessionProgress(input: {
    workspaceFolder?: string;
    task?: string;
    rollingSummary?: string;
    lastAssistant?: string;
    plan?: string;
    blockers?: string;
}): Promise<'kept' | 'written' | 'skipped'>;
/** Discover plan / BUGS / cards / AGENTS paths that exist (refs only, no bodies). */
export declare function discoverStatusRefs(workspaceRoot?: string): Promise<StatusRef[]>;
/**
 * Parse `git status --short --branch` and `git rev-parse HEAD` style outputs into a snapshot.
 * Pure — callers supply the strings (keeps this module free of vscode).
 */
export declare function parseRepoSnapshot(opts: {
    head?: string;
    statusShort?: string;
}): StatusRepoSnapshot | undefined;
