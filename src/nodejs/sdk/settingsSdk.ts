/**
 * Headless settings facade: settings.json, prefs.json, disk secrets.
 */

import { AiSettingsStore, type AiSettingsState, type AiServer, type McpServerConfig } from '../settings/aiSettingsStore';
import { readAiPref, writeAiPrefs } from '../settings/agentPrefs';
import { fakeExtensionContext } from './hostContext';
import { readDiskSecrets, serverApiKey, writeDiskSecrets, type DiskSecretsFile } from './diskSecrets';
import { ensureHomeLayout, homeRoot } from '../storage/paths';

export class SettingsSdk {
	private stores = new Map<string, AiSettingsStore>();

	private current(): AiSettingsStore | undefined {
		return this.stores.get(homeRoot());
	}

	async open(): Promise<AiSettingsStore> {
		await ensureHomeLayout();
		const key = homeRoot();
		let store = this.stores.get(key);
		if (!store) {
			store = new AiSettingsStore(fakeExtensionContext());
			await store.bootstrapSecrets();
			this.stores.set(key, store);
		}
		return store;
	}

	/** Drop the cached store so a later open() reads the current CODEFORGE_HOME. */
	reset(): void {
		this.stores.clear();
	}

	async getState(): Promise<AiSettingsState> {
		const store = await this.open();
		return store.getState();
	}

	async save(state: AiSettingsState): Promise<void> {
		const store = await this.open();
		await store.save(state);
		const secrets = readDiskSecrets();
		for (const server of state.servers) {
			if (server.apiKey?.trim()) {
				secrets.servers = { ...(secrets.servers ?? {}), [server.id]: { apiKey: server.apiKey.trim() } };
			}
		}
		for (const mcp of state.mcpServers) {
			if (mcp.apiKey?.trim() || mcp.env || mcp.headers) {
				secrets.mcp = {
					...(secrets.mcp ?? {}),
					[mcp.id]: {
						apiKey: mcp.apiKey,
						env: mcp.env,
						headers: mcp.headers,
					},
				};
			}
		}
		await writeDiskSecrets(secrets);
	}

	async setActiveModel(serverId: string, model: string): Promise<void> {
		const store = await this.open();
		await store.setActiveModel(serverId, model);
	}

	getPrefs(): Record<string, unknown> {
		return {
			weakModelMode: readAiPref('weakModelMode', 'off'),
			agentCheckpointSteps: readAiPref('agentCheckpointSteps', 30),
			agentHardCap: readAiPref('agentHardCap', 100),
			allowAll: readAiPref('allowAll', false),
		};
	}

	async setPrefs(patch: Record<string, unknown>): Promise<void> {
		await writeAiPrefs(patch);
	}

	getSecrets(): DiskSecretsFile {
		return readDiskSecrets();
	}

	async setServerApiKey(serverId: string, apiKey: string): Promise<void> {
		const secrets = readDiskSecrets();
		secrets.servers = { ...(secrets.servers ?? {}), [serverId]: { apiKey: apiKey.trim() } };
		await writeDiskSecrets(secrets);
	}

	activeLlm(): { server: AiServer; model: string; apiKey: string } {
		const store = this.current();
		if (!store) {
			throw new Error('NotRun: settings are not open');
		}
		const state = store.getState();
		const server = state.servers.find(s => s.id === state.activeServerId && s.enabled !== false);
		if (!server?.baseUrl?.trim()) {
			throw new Error('NotRun: no usable active server');
		}
		const model = state.activeModel || server.models[0];
		if (!model) throw new Error(`NotRun: no model selected on server ${server.name}`);
		const apiKey = server.apiKey || serverApiKey(server.id) || process.env.CODEFORGE_API_KEY || '';
		return { server: { ...server, apiKey }, model, apiKey };
	}

	mcpServers(): McpServerConfig[] {
		const store = this.current();
		if (!store) return [];
		return store.getState().mcpServers.filter(s => s.enabled !== false);
	}
}

export const settingsSdk = new SettingsSdk();
