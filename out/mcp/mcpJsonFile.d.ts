/**
 * Load MCP servers from Cursor-compatible mcp.json files.
 *
 * CodeForge connects only to the servers saved in Settings. These readers exist
 * so Import can copy ~/.CodeForge/mcp.json into that list. Startup does not
 * connect from a mcp.json file. Another app's ~/.cursor/mcp.json is never read.
 *
 * Schema fields: type, command, args, env, envFile, url, headers, auth, disabled/enabled
 * Interpolation: ${env:NAME}, ${userHome}, ${workspaceFolder}, ${workspaceFolderBasename},
 * ${pathSeparator}, ${/}, plus legacy ${NAME} for env keys.
 */
import type { McpServerConfig } from '../settings/aiSettingsStore';
export interface McpJsonInterpContext {
    workspaceFolder?: string;
}
/** Canonical CodeForge user MCP file (Cursor schema). */
export declare function codeforgeMcpJsonFile(): string;
export interface McpJsonPathOptions {
    /** When true, also read ~/.CodeForge/mcp.json. Default false: this workspace only. */
    includeUser?: boolean;
}
/**
 * True unless the caller stored an explicit false.
 * `resolveMcpJsonPaths` stays workspace-only when the option is omitted.
 * The extension does not use this to connect; Import copies the user file into Settings.
 */
export declare function includeUserCatalog(value: boolean | undefined): boolean;
/** Servers from a mcp.json file whose id is not already in the settings list. */
export declare function mcpServersMissingFromList(existing: McpServerConfig[], incoming: McpServerConfig[]): McpServerConfig[];
/**
 * Project files first. The user catalog is appended only when opted in, so a
 * later project entry still wins on the same server id.
 */
export declare function resolveMcpJsonPaths(workspaceFolder?: string, options?: McpJsonPathOptions): string[];
/** Parse KEY=VALUE lines from a .env file (stdio envFile, Cursor-compatible). */
export declare function parseEnvFile(filePath: string): Record<string, string>;
/** Load Cursor-format mcp.json from standard locations (later path wins on same id). */
export declare function loadMcpServersFromJsonFiles(workspaceFolder?: string, log?: (line: string) => void, options?: McpJsonPathOptions): McpServerConfig[];
/**
 * Merge settings UI MCP with file-based MCP.
 * File entries win on the same id (mcp.json is the Cursor-compatible source of truth).
 */
export declare function mergeMcpServerLists(fileServers: McpServerConfig[], settingsServers: McpServerConfig[], log?: (line: string) => void): McpServerConfig[];
/** Ensure ~/.CodeForge/mcp.json exists with empty Cursor schema (idempotent). */
export declare function ensureCodeforgeMcpJson(): Promise<void>;
/**
 * Parse a Cursor-compatible mcp.json snippet:
 * - full file `{ "mcpServers": { "id": { ... } } }`
 * - map `{ "id": { ... } }`
 * - single entry `"id": { ... }` (wrapped automatically)
 */
export declare function parseCursorMcpSnippet(text: string, ctx?: McpJsonInterpContext): McpServerConfig[];
/** Load one Cursor-format mcp.json file (tenant or project). */
export declare function loadCursorMcpJsonFile(filePath: string, ctx?: McpJsonInterpContext, log?: (line: string) => void): McpServerConfig[];
/** Write servers as Cursor-compatible `{ mcpServers: { ... } }`. */
export declare function writeCursorMcpJsonFile(filePath: string, servers: McpServerConfig[], opts?: {
    redactEnvValues?: boolean;
}): void;
