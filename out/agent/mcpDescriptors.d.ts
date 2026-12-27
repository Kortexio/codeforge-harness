/**
 * MCP tool descriptors on disk so the model can read a schema before mcp_call.
 * Server env, headers and args are never written.
 */
export interface McpDescriptor {
    server: string;
    name: string;
    description?: string;
    inputSchema?: Record<string, unknown>;
}
export declare function publishMcpDescriptors(tools: McpDescriptor[]): Promise<void>;
