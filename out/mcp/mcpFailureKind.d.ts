/**
 * Classify MCP connect failures for lastRefreshSummary (agent-readable).
 */
export type McpFailureClass = 'timeout' | 'exit' | '401' | 'other';
export declare function classifyMcpFailureMessage(msg: string): McpFailureClass;
/** One failure line: "name: timeout — detail" (keeps kind: mcp_failed on the summary). */
export declare function formatMcpFailureEntry(serverName: string, msg: string): string;
