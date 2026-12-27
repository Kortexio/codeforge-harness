/**
 * Path gate for catalog files that hold MCP credentials.
 * ai/mcps schema files are not catalog files and stay readable.
 */
export declare const MCP_CATALOG_REFUSAL = "The MCP catalog holds credentials. Use mcp_call.";
export declare function mcpCatalogPaths(workspaceRoot?: string): string[];
export declare function mcpCatalogRefusal(name: string, args: Record<string, unknown>, workspaceRoot?: string): string | undefined;
