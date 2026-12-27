/**
 * CodeForge AI — server / model / MCP configuration store
 *
 * Settings UI owns the full catalog.
 * QuickPick only switches the active model while working.
 */
import * as vscode from 'vscode';
export type ServerKind = 'openai' | 'anthropic' | 'google' | 'xai' | 'openrouter' | 'ollama' | 'vllm' | 'lmstudio' | 'custom';
/** Optional sampling overrides for an AI server (applied over llmSamplingOptions). */
export interface AiServerSampling {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    presence_penalty?: number;
    repeat_penalty?: number;
    min_p?: number;
    dry_multiplier?: number;
}
export interface AiServer {
    id: string;
    name: string;
    kind: ServerKind;
    baseUrl: string;
    apiKey?: string;
    /** Models available on this server (user-managed list). */
    models: string[];
    /**
     * Subset of `models` confirmed to accept image input, from "Refresh from API"
     * reading capability metadata (llama.cpp/llama-swap `capabilities: [...,"multimodal"]`).
     * Unset/empty → `visionRouting.visionModelsForServer` falls back to a name heuristic.
     */
    visionModels?: string[];
    /**
     * Context window for this server (tokens). Always the live server value
     * (/models or llama.cpp /slots). Compact, caps, and the UI mirror this.
     */
    numCtx?: number;
    /**
     * When true, requests send response_format=json_object (OpenAI-compat).
     * Useful for local servers that dump tool_calls into content as JSON.
     */
    forceJson?: boolean;
    /** Optional embedding model id for semantic retrieve. */
    embeddingModel?: string;
    /** Optional sampling overrides for this server. */
    sampling?: AiServerSampling;
    enabled: boolean;
}
export interface McpServerConfig {
    id: string;
    name: string;
    transport?: 'stdio' | 'http';
    command?: string;
    args?: string[];
    url?: string;
    /** HTTP/SSE headers from Cursor mcp.json (`headers`). */
    headers?: Record<string, string>;
    apiKey?: string;
    env?: Record<string, string>;
    /** Path to .env file (Cursor `envFile`, stdio only). */
    envFile?: string;
    enabled: boolean;
}
export interface AiSettingsState {
    servers: AiServer[];
    /** Active server id */
    activeServerId: string | null;
    /** Active model id/name on that server */
    activeModel: string | null;
    mcpServers: McpServerConfig[];
}
/** Overlay from a vertical (TriageHub / MS2 / CodeForgeZ) while a tenant is active. */
export interface SettingsProfile {
    id: string;
    label: string;
    state: AiSettingsState;
    onSave?: (s: AiSettingsState) => void | Promise<void>;
}
/** @deprecated alias — Studio callers may use AiSettingsProfile */
export type AiSettingsProfile = SettingsProfile;
export declare function getAiSettingsStore(): AiSettingsStore | undefined;
export declare class AiSettingsStore {
    private readonly context;
    private readonly _onDidChange;
    readonly onDidChange: vscode.Event<AiSettingsState>;
    private purgedPlaceholders;
    private unifiedOnce;
    private activeProfileOverlay;
    private secretsReady;
    private secretOverlay;
    /** Disk and secret writes in this window must not notify twice. */
    private ignoreDiskEvents;
    private lastNotified;
    private externalReload;
    private reloadPending;
    constructor(context: vscode.ExtensionContext);
    /**
     * Another window writes ~/.CodeForge/ai/settings.json and SecretStorage
     * without firing this window's `onDidChange`. Watch both and republish
     * only when the merged state actually differs.
     */
    private watchSharedSettings;
    private queueExternalReload;
    private drainExternalReloads;
    private reloadFromExternal;
    private emitChange;
    /** Load API keys / MCP secrets from SecretStorage (call once during activation). */
    bootstrapSecrets(): Promise<void>;
    private readRawState;
    private stripSecretsForPersistence;
    private mergeSecretOverlay;
    /** Point the AI panel at a tenant profile; pass undefined to restore global settings. */
    applyProfile(profile: SettingsProfile | undefined): void;
    /** @deprecated use applyProfile */
    setProfile(profile: SettingsProfile | undefined): void;
    activeProfile(): {
        id: string;
        label: string;
    } | undefined;
    /** @deprecated use activeProfile */
    getProfile(): {
        id: string;
        label: string;
    } | undefined;
    getState(): AiSettingsState;
    private normalizeState;
    /**
     * Import install + vscode:dev catalogs into ~/.CodeForge/ai/settings.json only
     * when that file does not exist yet. Once it exists, it is the catalog:
     * a removed server or a cleared URL/model list must not come back from an
     * older profile database on the next launch.
     */
    unifyProfiles(log?: (line: string) => void): Promise<AiSettingsState>;
    save(state: AiSettingsState): Promise<void>;
    private readDiskSync;
    private writeDisk;
    getActiveServer(): AiServer | undefined;
    getActiveSelection(): {
        server?: AiServer;
        model?: string;
    };
    setActiveModel(serverId: string, model: string): Promise<void>;
    /** Persist n_ctx reported by the live server (/models or llama.cpp /slots). */
    applyServerNumCtx(serverId: string, numCtx: number): Promise<void>;
    createServerDraft(kind?: ServerKind): AiServer;
    createMcpDraft(): McpServerConfig;
    /**
     * Official Atlassian Rovo MCP (Jira / Confluence / …) via mcp-remote OAuth proxy.
     * Same remote as Cursor’s Atlassian plugin: https://mcp.atlassian.com/v2/mcp
     */
    createAtlassianMcpPreset(): McpServerConfig;
    /** Add Atlassian preset if missing; returns the config (existing or new). */
    ensureAtlassianMcp(): Promise<{
        added: boolean;
        server: McpServerConfig;
    }>;
    /**
     * Official Azure MCP Server (`@azure/mcp`) — same args as Cursor / VS Code docs.
     * Auth uses local Azure credentials (`az login` / Entra ID).
     */
    createAzureMcpPreset(): McpServerConfig;
    /** Add Azure preset if missing; returns the config (existing or new). */
    ensureAzureMcp(): Promise<{
        added: boolean;
        server: McpServerConfig;
    }>;
    /**
     * Official GitHub remote MCP (hosted): https://api.githubcopilot.com/mcp/
     * Auth: paste a GitHub PAT into the MCP server API key field.
     */
    createGithubMcpPreset(): McpServerConfig;
    ensureGithubMcp(): Promise<{
        added: boolean;
        server: McpServerConfig;
    }>;
    /**
     * Local Azure DevOps MCP (`@azure-devops/mcp`) — recommended for clients
     * without Microsoft Entra OAuth (same guidance as Cursor / Claude).
     */
    createAzureDevOpsMcpPreset(organization: string): McpServerConfig;
    ensureAzureDevOpsMcp(organization?: string): Promise<{
        added: boolean;
        server: McpServerConfig;
        cancelled?: boolean;
    }>;
    /**
     * Only migrate legacy vscode settings when the user actually configured
     * a key or base URL. Never invent a fake OpenAI/gpt-4o server on first run.
     */
    private seedFromLegacySettings;
    /** Remove previously auto-seeded cloud servers (fake gpt-4o etc.), keep user drafts. */
    private dropUnconfiguredPlaceholders;
    private syncActiveToWorkspaceSettings;
}
export declare function kindLabel(kind: ServerKind): string;
export declare function defaultModelsFor(kind: ServerKind): string[];
export declare function defaultBaseUrlFor(kind: ServerKind): string;
/**
 * Profile databases are imported only before the shared settings file exists.
 * An existing file, even with an empty server list, is the user's catalog.
 */
export declare function shouldImportProfileCatalogs(disk: AiSettingsState | undefined): boolean;
/**
 * When `disk` is present, return it unchanged.
 * Otherwise fold profile snapshots with {@link mergeSettingsStates}.
 */
export declare function resolveSharedCatalog(disk: AiSettingsState | undefined, profileSnapshots: AiSettingsState[]): AiSettingsState;
/** Merge catalogs by server id, then by kind+baseUrl+name. Prefer keys / richer model lists. */
export declare function mergeSettingsStates(a: AiSettingsState, b: AiSettingsState): AiSettingsState;
