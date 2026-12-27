/**
 * Hand a chat session to the local worker and refuse a second writer on that session.
 */
export declare function workerScriptPath(extensionPath: string): string | undefined;
export declare function handoffSessionToWorker(input: {
    extensionPath: string;
    workspace: string;
    sessionId: string;
    task: string;
    serverId: string;
    apiKey?: string;
    model?: string;
}): {
    ok: true;
    pid: number;
} | {
    ok: false;
    detail: string;
};
/** Starts a worker for one coordinator thread and waits until that process exits. */
export declare function runThreadWorker(input: {
    extensionPath: string;
    workspace: string;
    task: string;
    serverId: string;
    apiKey?: string;
    model?: string;
}): Promise<{
    ok: boolean;
    report: string;
}>;
