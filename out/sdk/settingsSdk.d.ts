/**
 * Headless settings facade: settings.json, prefs.json, disk secrets.
 */
import { AiSettingsStore, type AiSettingsState, type AiServer, type McpServerConfig } from '../settings/aiSettingsStore';
import { type DiskSecretsFile } from './diskSecrets';
export declare class SettingsSdk {
    private stores;
    private current;
    open(): Promise<AiSettingsStore>;
    /** Drop the cached store so a later open() reads the current CODEFORGE_HOME. */
    reset(): void;
    getState(): Promise<AiSettingsState>;
    save(state: AiSettingsState): Promise<void>;
    setActiveModel(serverId: string, model: string): Promise<void>;
    getPrefs(): Record<string, unknown>;
    setPrefs(patch: Record<string, unknown>): Promise<void>;
    getSecrets(): DiskSecretsFile;
    setServerApiKey(serverId: string, apiKey: string): Promise<void>;
    activeLlm(): {
        server: AiServer;
        model: string;
        apiKey: string;
    };
    mcpServers(): McpServerConfig[];
}
export declare const settingsSdk: SettingsSdk;
