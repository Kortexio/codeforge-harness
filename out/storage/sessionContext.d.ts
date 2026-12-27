/**
 * Per-session runtime for in-process multi-user / multi-session hosts.
 * homeRoot(), the vscode mock, hooks, and keyed stores read this context.
 * CODEFORGE_HOME remains the CLI fallback when no session is active.
 */
export interface SessionContext {
    home: string;
    workspace?: string;
    sessionId?: string;
    profileHome?: string;
    hostPolicy?: string;
    hooks?: unknown;
    unattended?: boolean;
    config?: Record<string, unknown>;
    diagnostics?: Map<string, unknown>;
    memoryProvider?: unknown;
    agentRoot?: string;
}
export declare function getSessionContext(): SessionContext | undefined;
export declare function runWithSession<T>(ctx: SessionContext, fn: () => T): T;
/** Empty when no session is active, so CLI / unit tests keep the process fallback. */
export declare function sessionScopeKey(): string;
export declare function sessionHomeConfigured(): boolean;
export declare function hostPolicy(): string;
export declare function sessionBound<T>(slots: Map<string, T>, fallback: {
    value: T | undefined;
}, create: () => T, replace?: boolean): T;
export declare function sessionBoundGet<T>(slots: Map<string, T>, fallback: T | undefined): T | undefined;
