/**
 * Verification runs (the oracle's build and test commands) take one lock per workspace, in order.
 * Two runs in the same project would otherwise build over each other's files; two projects do not wait.
 */
export declare function withWorkspaceBuildLock<T>(workspaceRoot: string | undefined, run: () => Promise<T>): Promise<T>;
