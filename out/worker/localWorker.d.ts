/**
 * Local worker: runs one Agent session outside the IDE window.
 * Uses the real CodeForge home, forces the Plan 1 isolated jail, and writes state.db.
 */
export interface WorkerRunOptions {
    workspace: string;
    task: string;
    sessionId?: string;
    serverId?: string;
    model?: string;
    baseUrl?: string;
    apiKey?: string;
    provider?: string;
}
export interface WorkerRunResult {
    ok: boolean;
    sessionId: string;
    reply: string;
    detail: string;
}
export declare function forceWorkerSandboxEnv(): void;
export declare function assertWorkerIsolation(workspace: string): Promise<void>;
export declare function resolveWorkerApiKey(serverId: string, settingsKey: string | undefined): string;
export declare function isLoopbackUrl(baseUrl: string | undefined): boolean;
export declare function runLocalWorker(opts: WorkerRunOptions): Promise<WorkerRunResult>;
export declare function resumeWorkerState(sessionId: string): 'running' | 'completed' | 'failed' | 'missing';
