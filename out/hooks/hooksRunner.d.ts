/**
 * Cursor-like agent hooks (minimal).
 *
 * Project: {workspace}/.CodeForge/hooks.json + hooks/*
 * User:    ~/.CodeForge/hooks.json + hooks/*
 *
 * Events: preToolUse, beforeShellExecution
 * Handlers: type "command" — script gets JSON on stdin, returns JSON on stdout.
 * Fail-open: errors / missing scripts allow the tool.
 */
export type HookEvent = 'preToolUse' | 'beforeShellExecution';
export type HookPermission = 'allow' | 'deny';
export interface HookResult {
    permission: HookPermission;
    userMessage?: string;
}
export interface HookPayload {
    event: HookEvent;
    tool: string;
    args: Record<string, unknown>;
    command?: string;
    workspaceRoot?: string;
}
export declare function runAgentHooks(event: HookEvent, payload: Omit<HookPayload, 'event'>, log?: (line: string) => void): Promise<HookResult>;
