/**
 * Background shell jobs + await (Cursor AwaitShell parity, local).
 */
export interface BgShellJob {
    id: string;
    command: string;
    cwd: string;
    startedAt: number;
    done: boolean;
    exitCode: number | null;
    stdout: string;
    stderr: string;
    error?: string;
    pid?: number;
    snapshotPath?: string;
}
export declare function listBgJobs(): BgShellJob[];
export declare function getBgJob(id: string): BgShellJob | undefined;
/** Start a cmd.exe job without blocking the agent loop. */
export declare function startBgShell(command: string, cwd?: string): BgShellJob;
export interface AwaitShellResult {
    id: string;
    done: boolean;
    exitCode: number | null;
    matched?: boolean;
    elapsedMs: number;
    output: string;
}
/**
 * Wait until the job finishes, the pattern matches output, or timeout.
 */
export declare function awaitBgShell(id: string, opts?: {
    pattern?: string;
    blockUntilMs?: number;
}): Promise<AwaitShellResult>;
export declare function formatBgStart(job: BgShellJob): string;
