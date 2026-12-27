"use strict";
/**
 * Headless settings facade: settings.json, prefs.json, disk secrets.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.settingsSdk = exports.SettingsSdk = void 0;
const aiSettingsStore_1 = require("../settings/aiSettingsStore");
const agentPrefs_1 = require("../settings/agentPrefs");
const hostContext_1 = require("./hostContext");
const diskSecrets_1 = require("./diskSecrets");
const paths_1 = require("../storage/paths");
class SettingsSdk {
    stores = new Map();
    current() {
        return this.stores.get((0, paths_1.homeRoot)());
    }
    async open() {
        await (0, paths_1.ensureHomeLayout)();
        const key = (0, paths_1.homeRoot)();
        let store = this.stores.get(key);
        if (!store) {
            store = new aiSettingsStore_1.AiSettingsStore((0, hostContext_1.fakeExtensionContext)());
            await store.bootstrapSecrets();
            this.stores.set(key, store);
        }
        return store;
    }
    /** Drop the cached store so a later open() reads the current CODEFORGE_HOME. */
    reset() {
        this.stores.clear();
    }
    async getState() {
        const store = await this.open();
        return store.getState();
    }
    async save(state) {
        const store = await this.open();
        await store.save(state);
        const secrets = (0, diskSecrets_1.readDiskSecrets)();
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
        await (0, diskSecrets_1.writeDiskSecrets)(secrets);
    }
    async setActiveModel(serverId, model) {
        const store = await this.open();
        await store.setActiveModel(serverId, model);
    }
    getPrefs() {
        return {
            weakModelMode: (0, agentPrefs_1.readAiPref)('weakModelMode', 'off'),
            agentCheckpointSteps: (0, agentPrefs_1.readAiPref)('agentCheckpointSteps', 30),
            agentHardCap: (0, agentPrefs_1.readAiPref)('agentHardCap', 100),
            allowAll: (0, agentPrefs_1.readAiPref)('allowAll', false),
        };
    }
    async setPrefs(patch) {
        await (0, agentPrefs_1.writeAiPrefs)(patch);
    }
    getSecrets() {
        return (0, diskSecrets_1.readDiskSecrets)();
    }
    async setServerApiKey(serverId, apiKey) {
        const secrets = (0, diskSecrets_1.readDiskSecrets)();
        secrets.servers = { ...(secrets.servers ?? {}), [serverId]: { apiKey: apiKey.trim() } };
        await (0, diskSecrets_1.writeDiskSecrets)(secrets);
    }
    activeLlm() {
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
        if (!model)
            throw new Error(`NotRun: no model selected on server ${server.name}`);
        const apiKey = server.apiKey || (0, diskSecrets_1.serverApiKey)(server.id) || process.env.CODEFORGE_API_KEY || '';
        return { server: { ...server, apiKey }, model, apiKey };
    }
    mcpServers() {
        const store = this.current();
        if (!store)
            return [];
        return store.getState().mcpServers.filter(s => s.enabled !== false);
    }
}
exports.SettingsSdk = SettingsSdk;
exports.settingsSdk = new SettingsSdk();
//# sourceMappingURL=settingsSdk.js.map