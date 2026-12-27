/**
 * Pure MCP contract helpers. The client and the extension call these;
 * unit tests cover them without spawning a server.
 */
import type { McpServerConfig } from '../settings/aiSettingsStore';
export interface McpHintTool {
    serverName: string;
    fullName: string;
}
export interface McpToolIdentity {
    fullName: string;
    name: string;
    readOnlyHint?: boolean;
}
export declare function mcpServerFingerprint(server: McpServerConfig): string;
export declare function sameServerFingerprints(left: Map<string, string>, right: Map<string, string>): boolean;
export declare function fingerprintMap(servers: McpServerConfig[]): Map<string, string>;
/** First unresolved ${VAR} or ${env:VAR} in the spawn surface, if any. */
export declare function unresolvedMcpPlaceholder(server: McpServerConfig): string | undefined;
export declare function shouldRetryStdioFraming(errorMessage: string, stderr: string): boolean;
export declare function isStdioInitializeTimeout(errorMessage: string): boolean;
export interface JsonRpcBody {
    id?: number | string;
    result?: unknown;
    error?: {
        message?: string;
        code?: number;
    };
}
/** Parse an SSE body and return the JSON-RPC object for expectId, or the last one. */
export declare function parseSseJsonRpc(body: string, expectId?: number): JsonRpcBody | undefined;
export declare function isHttpInitializeFallback(status: number, message: string): boolean;
export declare function selectMcpTool<T extends {
    fullName: string;
    name: string;
}>(tools: T[], requested: string): {
    tool?: T;
    ambiguous?: string[];
};
export declare function applyMcpSessionHeader(headers: Record<string, string>, sessionId: string | undefined): Record<string, string>;
export declare function mcpCallSkipsApproval(name: string, args: {
    tool?: unknown;
}, tools: McpToolIdentity[]): boolean;
