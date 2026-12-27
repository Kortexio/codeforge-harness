/**
 * Tells the model where durable memory lives, and what the editor has open
 * on this turn. Folder list goes in the system prompt. Open files go on the
 * user message so the cached system prefix stays stable.
 */
export interface EditorTurnContext {
    openFiles?: string[];
    recentFiles?: string[];
    activeFile?: string;
    selection?: string;
}
export declare function terminalsDir(workspaceRoot: string): string;
export declare function mcpDescriptorsDir(): string;
export interface McpHintTool {
    serverName: string;
    fullName: string;
}
/** System-prompt line for the connected MCP catalog. Empty catalog still returns a stop rule. */
export declare function formatMcpHint(tools: McpHintTool[], schemaDir?: string): string;
/** System block. Lists only folders that exist on disk. */
export declare function formatEnvironmentForPrompt(workspaceRoot: string | undefined, sessionId?: string | null): Promise<string>;
/** Appended to the current user message. Empty when the editor sent nothing. */
export declare function formatEditorTurnContext(ctx: EditorTurnContext | undefined): string;
