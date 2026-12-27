/**
 * MCP client with stdio framing (Content-Length + NDJSON) + HTTP JSON-RPC.
 *
 * mcp-remote (Atlassian Rovo) and zuora-mcp speak newline-delimited JSON on stdio.
 * Official SDK servers (@azure/mcp, @azure-devops/mcp, …) use Content-Length.
 */
import * as vscode from 'vscode';
import { McpServerConfig } from '../settings/aiSettingsStore';
export interface McpToolDef {
    serverId: string;
    serverName: string;
    name: string;
    fullName: string;
    description?: string;
    inputSchema?: Record<string, unknown>;
    readOnlyHint?: boolean;
}
type StdioFraming = 'content-length' | 'ndjson';
export declare class McpClientManager {
    private processes;
    private framing;
    private nextId;
    private pending;
    private buffers;
    private tools;
    private httpMeta;
    private readonly output;
    /** Last refresh summary for UI / commands */
    lastRefreshSummary: string;
    private refreshGen;
    private refreshLock;
    /** Servers from AI Settings / mcp.json merge. */
    private settingsServers;
    /** Extra servers contributed by extensions (keyed by owner, e.g. active Zuora tenant). */
    private readonly contributions;
    private serverFingerprints;
    private liveConfigs;
    private httpSessions;
    private stderrTail;
    private readonly closingProcs;
    private unexpectedExits;
    private readonly readyServers;
    private disposed;
    constructor(output: vscode.OutputChannel);
    listTools(): McpToolDef[];
    showOutput(preserveFocus?: boolean): void;
    getHttpServer(serverId: string): McpServerConfig | undefined;
    /** Remember settings/file MCP and reconnect, keeping extension contributions. */
    refresh(servers: McpServerConfig[], opts?: {
        force?: boolean;
    }): Promise<void>;
    /**
     * Register MCP servers owned by an extension (replaced as a set).
     * Pass [] to remove that owner's servers. Reconnects immediately.
     */
    setContribution(owner: string, servers: McpServerConfig[]): Promise<void>;
    /**
     * Product tenant owners (`triagehub:…`, `managed-services:…`, `codeforge-zuora:…`)
     * replace Settings/Cursor MCP so the agent only sees that tenant's servers.
     */
    private static readonly TENANT_OWNER_PREFIXES;
    private isTenantExclusiveOwner;
    private mergedServers;
    private connectAll;
    private publishTools;
    callTool(fullName: string, args: Record<string, unknown>): Promise<string>;
    private httpHeaders;
    invokeHttp(server: McpServerConfig, name: string, args: Record<string, unknown>): Promise<string>;
    dispose(): Promise<void>;
    private connectStdio;
    private openStdio;
    private onStdioExit;
    private rememberTools;
    private connectHttp;
    private postHttp;
    private onData;
    private rejectPendingForServer;
    private handleMessage;
    private rpc;
}
export declare function detectStdioFraming(server: McpServerConfig): StdioFraming;
export declare function initMcp(output: vscode.OutputChannel): McpClientManager;
export declare function getMcp(): McpClientManager | undefined;
export {};
