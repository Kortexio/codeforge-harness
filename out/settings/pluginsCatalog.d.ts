/**
 * CodeForge Plugins marketplace catalog (Cursor-style Discover / Featured).
 * Installable entries wire to MCP presets or open the MCP editor.
 */
export type PluginKind = 'mcp' | 'skill';
export type PluginSection = 'discover' | 'featured' | 'productivity' | 'infrastructure' | 'skills';
export type PluginInstallAction = 'atlassian' | 'azure' | 'github' | 'azure-devops' | 'mcp-preset' | 'none';
export interface PluginMcpPreset {
    id: string;
    name: string;
    transport?: 'stdio' | 'http';
    command?: string;
    args?: string[];
    url?: string;
    /** Hint shown after Add (env / token / org) */
    hint?: string;
}
export interface PluginCatalogItem {
    id: string;
    name: string;
    description: string;
    kind: PluginKind;
    section: PluginSection;
    /** Marketplace filter chip */
    marketplace: 'codeforge' | 'personal';
    publisher: string;
    /** Short label inside the icon tile */
    iconLabel: string;
    /** CSS color for the icon tile background */
    iconColor: string;
    installAction: PluginInstallAction;
    /** Detect installed MCP by id / name / args / url substring */
    matchMcp?: {
        ids?: string[];
        nameRe?: string;
        argsRe?: string;
        urlRe?: string;
    };
    /** stdio/http preset when installAction === 'mcp-preset' */
    mcpPreset?: PluginMcpPreset;
    /** Show in Discover carousel */
    discover?: boolean;
    /** Show in Featured grid */
    featured?: boolean;
}
export declare const PLUGIN_CATALOG: PluginCatalogItem[];
export interface McpLike {
    id: string;
    name: string;
    args?: string[];
    url?: string;
}
export declare function isPluginInstalled(plugin: PluginCatalogItem, mcpServers: McpLike[]): boolean;
