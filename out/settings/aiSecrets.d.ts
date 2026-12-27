/**
 * SecretStorage for API keys and MCP sensitive fields (not in settings.json / webview).
 */
import * as vscode from 'vscode';
import type { AiServer, McpServerConfig } from './aiSettingsStore';
export declare const MASKED_SECRET = "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
export declare function cachedEmbeddingApiKey(): string;
export declare function loadEmbeddingApiKey(context: vscode.ExtensionContext): Promise<string>;
export declare function saveEmbeddingApiKey(context: vscode.ExtensionContext, apiKey: string): Promise<void>;
export declare function loadServerSecrets(context: vscode.ExtensionContext, servers: AiServer[]): Promise<AiServer[]>;
export declare function persistServerSecret(context: vscode.ExtensionContext, serverId: string, apiKey: string | undefined): Promise<void>;
export declare function loadMcpSecrets(context: vscode.ExtensionContext, servers: McpServerConfig[]): Promise<McpServerConfig[]>;
export declare function keepStoredSecret(incoming: string | undefined, previous: string | undefined): string | undefined;
export declare function keepStoredRecord(incoming: Record<string, string> | undefined, previous: Record<string, string> | undefined): Record<string, string> | undefined;
export declare function persistMcpSecrets(context: vscode.ExtensionContext, server: McpServerConfig): Promise<void>;
export declare function maskStateForWebview<T extends {
    apiKey?: string;
    env?: Record<string, string>;
    headers?: Record<string, string>;
}>(item: T): T;
/** One-time migration from plaintext settings / globalState into SecretStorage. */
export declare function migrateLegacySecretsToStorage(context: vscode.ExtensionContext, state: {
    servers: AiServer[];
    mcpServers: McpServerConfig[];
}): Promise<void>;
