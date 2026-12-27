/**
 * Terminal snapshots under ~/.CodeForge/projects/<hash>/terminals/.
 * The model reads them with search/read. Output is capped and files expire.
 */
export interface TerminalSnap {
    workspaceRoot: string;
    id: string;
    pid?: number;
    cwd: string;
    command: string;
    started: string;
    exitCode: number | null;
    running: boolean;
    output: string;
}
export declare function terminalSnapshotPath(workspaceRoot: string, id: string): string;
export declare function writeTerminalSnapshot(snap: TerminalSnap): void;
/** Coalesce writes while the process is still running. */
export declare function scheduleTerminalSnapshot(snap: TerminalSnap): void;
