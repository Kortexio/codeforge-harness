"use strict";
/**
 * CodeForge AI — server / model / MCP configuration store
 *
 * Settings UI owns the full catalog.
 * QuickPick only switches the active model while working.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiSettingsStore = void 0;
exports.getAiSettingsStore = getAiSettingsStore;
exports.kindLabel = kindLabel;
exports.defaultModelsFor = defaultModelsFor;
exports.defaultBaseUrlFor = defaultBaseUrlFor;
exports.shouldImportProfileCatalogs = shouldImportProfileCatalogs;
exports.resolveSharedCatalog = resolveSharedCatalog;
exports.mergeSettingsStates = mergeSettingsStates;
const vscode = __importStar(require("vscode"));
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const sessionContext_1 = require("../storage/sessionContext");
const agentPrefs_1 = require("./agentPrefs");
const settingsProfileImport_1 = require("./settingsProfileImport");
const aiSecrets_1 = require("./aiSecrets");
const STATE_KEY = 'codeforge.ai.settings.v1';
const LEGACY_STATE_KEY = 'opencodeide.ai.settings.v1';
const DEFAULT_MODELS = {
    openai: ['gpt-4o', 'gpt-4o-mini', 'o3-mini'],
    anthropic: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
    google: ['gemini-2.0-flash', 'gemini-1.5-pro'],
    xai: ['grok-2', 'grok-2-mini'],
    openrouter: ['anthropic/claude-sonnet-4', 'openai/gpt-4o'],
    ollama: ['llama3.2', 'qwen2.5-coder', 'deepseek-coder-v2'],
    vllm: ['default'],
    lmstudio: ['local-model'],
    custom: ['default'],
};
const DEFAULT_BASE_URL = {
    openai: 'https://api.openai.com/v1',
    // Prefer OpenAI-compatible Anthropic endpoint when available; native API handled in agent loop
    anthropic: 'https://api.anthropic.com/v1',
    google: 'https://generativelanguage.googleapis.com/v1beta',
    xai: 'https://api.x.ai/v1',
    openrouter: 'https://openrouter.ai/api/v1',
    ollama: 'http://localhost:11434/v1',
    vllm: 'http://localhost:8000/v1',
    lmstudio: 'http://localhost:1234/v1',
    custom: '',
};
function emptyState() {
    return {
        servers: [],
        activeServerId: null,
        activeModel: null,
        mcpServers: [],
    };
}
/** Cloud providers without an API key are not usable for chat. */
function isUsableServer(server) {
    const local = server.kind === 'ollama' || server.kind === 'lmstudio' || server.kind === 'vllm';
    if (local) {
        return Boolean(server.baseUrl?.trim()) && server.enabled !== false;
    }
    if (server.kind === 'custom') {
        return Boolean(server.baseUrl?.trim());
    }
    return Boolean(server.apiKey?.trim());
}
/** Old first-run seed filled DEFAULT_MODELS without a key — not a user draft. */
function looksLikeLegacyAutoSeed(server) {
    if (server.apiKey?.trim())
        return false;
    const local = server.kind === 'ollama' || server.kind === 'lmstudio' || server.kind === 'vllm';
    if (local || server.kind === 'custom')
        return false;
    const defaults = DEFAULT_MODELS[server.kind] ?? [];
    if (!defaults.length || !server.models?.length)
        return false;
    return defaults.every(m => server.models.includes(m));
}
const boundSlots = new Map();
let boundStore;
function getAiSettingsStore() {
    return (0, sessionContext_1.sessionBoundGet)(boundSlots, boundStore);
}
function bindStore(store) {
    const key = (0, sessionContext_1.sessionScopeKey)();
    if (key)
        boundSlots.set(key, store);
    else
        boundStore = store;
}
class AiSettingsStore {
    context;
    _onDidChange = new vscode.EventEmitter();
    onDidChange = this._onDidChange.event;
    purgedPlaceholders = false;
    unifiedOnce = false;
    activeProfileOverlay;
    secretsReady = false;
    secretOverlay;
    /** Disk and secret writes in this window must not notify twice. */
    ignoreDiskEvents = false;
    lastNotified = '';
    externalReload;
    reloadPending = false;
    constructor(context) {
        this.context = context;
        bindStore(this);
        this.watchSharedSettings();
    }
    /**
     * Another window writes ~/.CodeForge/ai/settings.json and SecretStorage
     * without firing this window's `onDidChange`. Watch both and republish
     * only when the merged state actually differs.
     */
    watchSharedSettings() {
        const file = (0, paths_1.aiSettingsFile)();
        const pattern = new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), path.basename(file));
        const watcher = vscode.workspace.createFileSystemWatcher(pattern);
        const reload = () => this.queueExternalReload();
        this.context.subscriptions.push(watcher, watcher.onDidChange(reload), watcher.onDidCreate(reload), watcher.onDidDelete(reload), this.context.secrets.onDidChange(reload));
    }
    queueExternalReload() {
        if (this.ignoreDiskEvents || this.activeProfileOverlay)
            return;
        if (this.externalReload) {
            this.reloadPending = true;
            return;
        }
        this.externalReload = this.drainExternalReloads().finally(() => {
            this.externalReload = undefined;
        });
    }
    async drainExternalReloads() {
        do {
            this.reloadPending = false;
            await this.reloadFromExternal();
        } while (this.reloadPending && !this.ignoreDiskEvents && !this.activeProfileOverlay);
    }
    async reloadFromExternal() {
        const raw = this.readDiskSync() ?? this.readRawState();
        if (this.secretsReady) {
            const servers = await (0, aiSecrets_1.loadServerSecrets)(this.context, raw.servers ?? []);
            const mcpServers = await (0, aiSecrets_1.loadMcpSecrets)(this.context, raw.mcpServers ?? []);
            this.secretOverlay = { ...raw, servers, mcpServers };
        }
        if (this.ignoreDiskEvents || this.activeProfileOverlay)
            return;
        const state = this.getState();
        const fingerprint = JSON.stringify(state);
        if (fingerprint === this.lastNotified)
            return;
        this.lastNotified = fingerprint;
        this._onDidChange.fire(state);
    }
    emitChange(state) {
        this.lastNotified = JSON.stringify(state);
        this._onDidChange.fire(state);
    }
    /** Load API keys / MCP secrets from SecretStorage (call once during activation). */
    async bootstrapSecrets() {
        if (this.secretsReady)
            return;
        this.ignoreDiskEvents = true;
        try {
            const raw = this.readRawState();
            await (0, aiSecrets_1.migrateLegacySecretsToStorage)(this.context, raw);
            const withServers = await (0, aiSecrets_1.loadServerSecrets)(this.context, raw.servers);
            const withMcp = await (0, aiSecrets_1.loadMcpSecrets)(this.context, raw.mcpServers);
            const merged = {
                ...raw,
                servers: withServers,
                mcpServers: withMcp,
            };
            this.secretOverlay = merged;
            await this.context.globalState.update(STATE_KEY, this.stripSecretsForPersistence(merged));
            await this.writeDisk(this.stripSecretsForPersistence(merged));
            this.secretsReady = true;
            this.emitChange(this.getState());
        }
        finally {
            this.ignoreDiskEvents = false;
        }
    }
    readRawState() {
        if (this.activeProfileOverlay) {
            return structuredClone(this.activeProfileOverlay.state);
        }
        const disk = this.readDiskSync();
        const raw = this.context.globalState.get(STATE_KEY) ??
            this.context.globalState.get(LEGACY_STATE_KEY);
        if (disk && Array.isArray(disk.servers))
            return disk;
        if (raw && Array.isArray(raw.servers))
            return raw;
        return this.seedFromLegacySettings();
    }
    stripSecretsForPersistence(state) {
        return {
            ...state,
            servers: (state.servers ?? []).map(s => ({ ...s, apiKey: undefined })),
            mcpServers: (state.mcpServers ?? []).map(m => ({
                ...m,
                apiKey: undefined,
                env: undefined,
                headers: undefined,
            })),
        };
    }
    mergeSecretOverlay(state) {
        const overlay = this.secretOverlay;
        if (!overlay)
            return state;
        const servers = state.servers.map(s => {
            const from = overlay.servers.find(x => x.id === s.id);
            return from?.apiKey ? { ...s, apiKey: from.apiKey } : s;
        });
        const mcpServers = state.mcpServers.map(m => {
            const from = overlay.mcpServers.find(x => x.id === m.id);
            return from
                ? {
                    ...m,
                    apiKey: from.apiKey ?? m.apiKey,
                    env: from.env ?? m.env,
                    headers: from.headers ?? m.headers,
                }
                : m;
        });
        return { ...state, servers, mcpServers };
    }
    /** Point the AI panel at a tenant profile; pass undefined to restore global settings. */
    applyProfile(profile) {
        this.activeProfileOverlay = profile
            ? { ...profile, state: structuredClone(profile.state) }
            : undefined;
        this.emitChange(this.getState());
    }
    /** @deprecated use applyProfile */
    setProfile(profile) {
        this.applyProfile(profile);
    }
    activeProfile() {
        const p = this.activeProfileOverlay;
        return p ? { id: p.id, label: p.label } : undefined;
    }
    /** @deprecated use activeProfile */
    getProfile() {
        return this.activeProfile();
    }
    getState() {
        if (this.activeProfileOverlay) {
            return this.normalizeState(this.activeProfileOverlay.state);
        }
        const disk = this.readDiskSync();
        const raw = this.context.globalState.get(STATE_KEY) ??
            this.context.globalState.get(LEGACY_STATE_KEY);
        let state;
        if (disk && Array.isArray(disk.servers)) {
            // Shared disk file is the source of truth across profiles.
            state = disk;
        }
        else if (raw && Array.isArray(raw.servers)) {
            state = raw;
        }
        else {
            return this.seedFromLegacySettings();
        }
        return this.mergeSecretOverlay(this.normalizeState(state));
    }
    normalizeState(state) {
        const next = {
            servers: (state.servers ?? []).map(s => ({
                ...s,
                numCtx: typeof s.numCtx === 'number' && s.numCtx >= 2048 ? s.numCtx : undefined,
                forceJson: s.forceJson === true,
            })),
            activeServerId: state.activeServerId ?? null,
            activeModel: state.activeModel ?? null,
            mcpServers: state.mcpServers ?? [],
        };
        return this.dropUnconfiguredPlaceholders(next);
    }
    /**
     * Import install + vscode:dev catalogs into ~/.CodeForge/ai/settings.json only
     * when that file does not exist yet. Once it exists, it is the catalog:
     * a removed server or a cleared URL/model list must not come back from an
     * older profile database on the next launch.
     */
    async unifyProfiles(log) {
        if (this.unifiedOnce) {
            return this.getState();
        }
        this.unifiedOnce = true;
        const disk = this.readDiskSync();
        if (!shouldImportProfileCatalogs(disk)) {
            log?.(`AI settings kept from ${(0, paths_1.aiSettingsFile)()} (${disk?.servers.length ?? 0} server(s)); profile catalogs are not merged back`);
            return this.getState();
        }
        const current = this.getState();
        const fromProfiles = await (0, settingsProfileImport_1.readSettingsFromProfileDbs)(log);
        const merged = resolveSharedCatalog(undefined, [current, ...fromProfiles]);
        await this.save(merged);
        log?.(`AI settings unified: ${merged.servers.length} server(s), active=${merged.activeModel ?? '(none)'} → ${(0, paths_1.aiSettingsFile)()}`);
        return merged;
    }
    async save(state) {
        this.ignoreDiskEvents = true;
        try {
            for (const s of state.servers) {
                await (0, aiSecrets_1.persistServerSecret)(this.context, s.id, s.apiKey);
            }
            for (const m of state.mcpServers) {
                await (0, aiSecrets_1.persistMcpSecrets)(this.context, m);
            }
            const persisted = this.stripSecretsForPersistence(state);
            if (this.activeProfileOverlay?.onSave) {
                this.activeProfileOverlay.state = state;
                await this.activeProfileOverlay.onSave(persisted);
                this.emitChange(this.getState());
                return;
            }
            // Overlay without onSave must not trap getState() on a stale in-memory copy
            // (e.g. a tenant MCP push that only set mcpServers). Persist globally.
            if (this.activeProfileOverlay) {
                this.activeProfileOverlay = undefined;
            }
            this.secretOverlay = state;
            await this.context.globalState.update(STATE_KEY, persisted);
            await this.writeDisk(persisted);
            await this.syncActiveToWorkspaceSettings(state);
            this.emitChange(this.getState());
        }
        finally {
            this.ignoreDiskEvents = false;
        }
    }
    readDiskSync() {
        try {
            // sync read — getState is sync today
            const raw = (0, fs_1.readFileSync)((0, paths_1.aiSettingsFile)(), 'utf8');
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.servers)) {
                return parsed;
            }
        }
        catch {
            /* missing */
        }
        return undefined;
    }
    async writeDisk(state) {
        try {
            await (0, paths_1.ensureDir)(path.join((0, paths_1.homeRoot)(), 'ai'));
            await fs.writeFile((0, paths_1.aiSettingsFile)(), JSON.stringify(state, null, 2), 'utf8');
        }
        catch (err) {
            console.warn('[codeforge] failed to write shared AI settings:', err instanceof Error ? err.message : err);
        }
    }
    getActiveServer() {
        const state = this.getState();
        return state.servers.find(s => s.id === state.activeServerId && s.enabled && isUsableServer(s));
    }
    getActiveSelection() {
        const state = this.getState();
        const server = state.servers.find(s => s.id === state.activeServerId && s.enabled && isUsableServer(s));
        if (!server) {
            return {};
        }
        const model = state.activeModel && server.models.includes(state.activeModel)
            ? state.activeModel
            : server.models[0];
        return { server, model };
    }
    async setActiveModel(serverId, model) {
        const state = this.getState();
        state.activeServerId = serverId;
        state.activeModel = model;
        await this.save(state);
    }
    /** Persist n_ctx reported by the live server (/models or llama.cpp /slots). */
    async applyServerNumCtx(serverId, numCtx) {
        const n = Math.floor(numCtx);
        if (!Number.isFinite(n) || n < 2048)
            return;
        const state = this.getState();
        const server = state.servers.find(s => s.id === serverId);
        if (!server)
            return;
        // Already mirrored on the server — do not touch workspace settings.
        // codeforge.ai.contextBudget is included:false (unregistered); updating it
        // throws and used to re-enter save → onDidChange → probe → loop.
        if (server.numCtx === n)
            return;
        server.numCtx = n;
        await this.save(state);
    }
    createServerDraft(kind = 'openai') {
        return {
            id: (0, crypto_1.randomUUID)(),
            name: kindLabel(kind),
            kind,
            baseUrl: DEFAULT_BASE_URL[kind] ?? '',
            apiKey: '',
            // Start empty — user fetches models or types ids after adding a real server.
            models: [],
            forceJson: false,
            enabled: true,
        };
    }
    createMcpDraft() {
        return {
            id: (0, crypto_1.randomUUID)(),
            name: 'MCP Server',
            transport: 'stdio',
            command: '',
            args: [],
            url: '',
            apiKey: '',
            env: undefined,
            enabled: true,
        };
    }
    /**
     * Official Atlassian Rovo MCP (Jira / Confluence / …) via mcp-remote OAuth proxy.
     * Same remote as Cursor’s Atlassian plugin: https://mcp.atlassian.com/v2/mcp
     */
    createAtlassianMcpPreset() {
        return {
            id: 'atlassian-rovo',
            name: 'Atlassian',
            transport: 'stdio',
            command: 'npx',
            args: ['-y', 'mcp-remote@latest', 'https://mcp.atlassian.com/v2/mcp'],
            url: '',
            apiKey: '',
            env: undefined,
            enabled: true,
        };
    }
    /** Add Atlassian preset if missing; returns the config (existing or new). */
    async ensureAtlassianMcp() {
        const state = this.getState();
        const existing = state.mcpServers.find(s => s.id === 'atlassian-rovo' ||
            /^atlassian$/i.test(s.name.trim()) ||
            (s.args ?? []).some(a => /mcp\.atlassian\.com/i.test(a)));
        if (existing) {
            return { added: false, server: existing };
        }
        const server = this.createAtlassianMcpPreset();
        state.mcpServers.push(server);
        await this.save(state);
        return { added: true, server };
    }
    /**
     * Official Azure MCP Server (`@azure/mcp`) — same args as Cursor / VS Code docs.
     * Auth uses local Azure credentials (`az login` / Entra ID).
     */
    createAzureMcpPreset() {
        return {
            id: 'azure-mcp',
            name: 'Azure',
            transport: 'stdio',
            command: 'npx',
            args: ['-y', '@azure/mcp@latest', 'server', 'start'],
            url: '',
            apiKey: '',
            env: undefined,
            enabled: true,
        };
    }
    /** Add Azure preset if missing; returns the config (existing or new). */
    async ensureAzureMcp() {
        const state = this.getState();
        const existing = state.mcpServers.find(s => s.id === 'azure-mcp' ||
            /^azure(\s+mcp(\s+server)?)?$/i.test(s.name.trim()) ||
            (s.args ?? []).some(a => /@azure\/mcp/i.test(a)));
        if (existing) {
            return { added: false, server: existing };
        }
        const server = this.createAzureMcpPreset();
        state.mcpServers.push(server);
        await this.save(state);
        return { added: true, server };
    }
    /**
     * Official GitHub remote MCP (hosted): https://api.githubcopilot.com/mcp/
     * Auth: paste a GitHub PAT into the MCP server API key field.
     */
    createGithubMcpPreset() {
        return {
            id: 'github-mcp',
            name: 'GitHub',
            transport: 'http',
            command: '',
            args: [],
            url: 'https://api.githubcopilot.com/mcp/',
            apiKey: '',
            env: undefined,
            enabled: true,
        };
    }
    async ensureGithubMcp() {
        const state = this.getState();
        const existing = state.mcpServers.find(s => s.id === 'github-mcp' ||
            /^github$/i.test(s.name.trim()) ||
            /api\.githubcopilot\.com\/mcp/i.test(s.url ?? '') ||
            (s.args ?? []).some(a => /github-mcp-server|@modelcontextprotocol\/server-github/i.test(a)));
        if (existing) {
            return { added: false, server: existing };
        }
        const server = this.createGithubMcpPreset();
        state.mcpServers.push(server);
        await this.save(state);
        return { added: true, server };
    }
    /**
     * Local Azure DevOps MCP (`@azure-devops/mcp`) — recommended for clients
     * without Microsoft Entra OAuth (same guidance as Cursor / Claude).
     */
    createAzureDevOpsMcpPreset(organization) {
        const org = organization
            .trim()
            .replace(/^https?:\/\/dev\.azure\.com\//i, '')
            .replace(/\/$/, '');
        return {
            id: 'azure-devops-mcp',
            name: 'Azure DevOps',
            transport: 'stdio',
            command: 'npx',
            args: ['-y', '@azure-devops/mcp', org],
            url: '',
            apiKey: '',
            env: undefined,
            enabled: true,
        };
    }
    async ensureAzureDevOpsMcp(organization) {
        const state = this.getState();
        const existing = state.mcpServers.find(s => s.id === 'azure-devops-mcp' ||
            /azure\s*devops|^ado$/i.test(s.name.trim()) ||
            (s.args ?? []).some(a => /@azure-devops\/mcp|mcp\.dev\.azure\.com/i.test(a)) ||
            /mcp\.dev\.azure\.com/i.test(s.url ?? ''));
        if (existing) {
            return { added: false, server: existing };
        }
        let org = (organization ?? '').trim();
        if (!org) {
            org =
                (await vscode.window.showInputBox({
                    title: 'Azure DevOps organization',
                    prompt: 'Organization name only (e.g. contoso), not the full URL',
                    placeHolder: 'contoso',
                    ignoreFocusOut: true,
                    validateInput: v => !v?.trim()
                        ? 'Organization is required'
                        : /\s/.test(v.trim())
                            ? 'Use the organization slug, without spaces'
                            : undefined,
                }))?.trim() ?? '';
        }
        if (!org) {
            return {
                added: false,
                cancelled: true,
                server: this.createAzureDevOpsMcpPreset('YOUR_ORG'),
            };
        }
        const server = this.createAzureDevOpsMcpPreset(org);
        state.mcpServers.push(server);
        await this.save(state);
        return { added: true, server };
    }
    /**
     * Only migrate legacy vscode settings when the user actually configured
     * a key or base URL. Never invent a fake OpenAI/gpt-4o server on first run.
     */
    seedFromLegacySettings() {
        const apiKey = (0, agentPrefs_1.readAiPref)('apiKey', '').trim();
        const baseUrl = (0, agentPrefs_1.readAiPref)('baseUrl', '').trim();
        const kind = (0, agentPrefs_1.readAiPref)('provider', 'openai') || 'openai';
        // Only migrate when the user actually configured something.
        if (!apiKey && !baseUrl) {
            const empty = emptyState();
            void this.context.globalState.update(STATE_KEY, empty);
            return empty;
        }
        const model = (0, agentPrefs_1.readAiPref)('model', '').trim();
        const server = {
            id: (0, crypto_1.randomUUID)(),
            name: kindLabel(kind),
            kind,
            baseUrl: baseUrl || DEFAULT_BASE_URL[kind] || '',
            apiKey,
            models: model ? [model] : [],
            forceJson: false,
            enabled: true,
        };
        if (!isUsableServer(server)) {
            const empty = emptyState();
            void this.context.globalState.update(STATE_KEY, empty);
            return empty;
        }
        const state = {
            servers: [server],
            activeServerId: server.id,
            activeModel: model || null,
            mcpServers: [],
        };
        void this.context.globalState.update(STATE_KEY, state);
        return state;
    }
    /** Remove previously auto-seeded cloud servers (fake gpt-4o etc.), keep user drafts. */
    dropUnconfiguredPlaceholders(state) {
        const kept = state.servers.filter(s => !looksLikeLegacyAutoSeed(s));
        if (kept.length === state.servers.length) {
            return state;
        }
        const next = {
            ...state,
            servers: kept,
            activeServerId: kept.some(s => s.id === state.activeServerId)
                ? state.activeServerId
                : kept[0]?.id ?? null,
            activeModel: kept.some(s => s.id === state.activeServerId)
                ? state.activeModel
                : kept[0]?.models[0] ?? null,
        };
        if (!this.purgedPlaceholders) {
            this.purgedPlaceholders = true;
            void this.context.globalState.update(STATE_KEY, next);
        }
        return next;
    }
    async syncActiveToWorkspaceSettings(state) {
        const server = state.servers.find(s => s.id === state.activeServerId);
        if (!server) {
            await (0, agentPrefs_1.writeAiPrefs)({ provider: 'openai', baseUrl: '', apiKey: '', model: '' });
            return;
        }
        await (0, agentPrefs_1.writeAiPrefs)({
            provider: server.kind,
            baseUrl: server.baseUrl,
            apiKey: '',
            model: state.activeModel ?? server.models[0] ?? '',
        });
    }
}
exports.AiSettingsStore = AiSettingsStore;
function kindLabel(kind) {
    switch (kind) {
        case 'openai': return 'OpenAI';
        case 'anthropic': return 'Anthropic';
        case 'google': return 'Google';
        case 'xai': return 'xAI';
        case 'openrouter': return 'OpenRouter';
        case 'ollama': return 'Ollama';
        case 'vllm': return 'vLLM';
        case 'lmstudio': return 'LM Studio';
        case 'custom': return 'Custom OpenAI-compatible';
        default: return kind;
    }
}
function defaultModelsFor(kind) {
    return [...(DEFAULT_MODELS[kind] ?? ['default'])];
}
function defaultBaseUrlFor(kind) {
    return DEFAULT_BASE_URL[kind] ?? '';
}
/**
 * Profile databases are imported only before the shared settings file exists.
 * An existing file, even with an empty server list, is the user's catalog.
 */
function shouldImportProfileCatalogs(disk) {
    return !(disk && Array.isArray(disk.servers));
}
/**
 * When `disk` is present, return it unchanged.
 * Otherwise fold profile snapshots with {@link mergeSettingsStates}.
 */
function resolveSharedCatalog(disk, profileSnapshots) {
    if (disk && Array.isArray(disk.servers)) {
        return disk;
    }
    let merged = emptyState();
    for (const other of profileSnapshots) {
        merged = mergeSettingsStates(merged, other);
    }
    return merged;
}
/** Merge catalogs by server id, then by kind+baseUrl+name. Prefer keys / richer model lists. */
function mergeSettingsStates(a, b) {
    const servers = new Map();
    const fingerprint = (s) => `${s.kind}::${(s.baseUrl || '').replace(/\/$/, '').toLowerCase()}::${(s.name || '').toLowerCase()}`;
    const upsert = (s) => {
        const byId = servers.get(s.id);
        const byFp = [...servers.values()].find(x => fingerprint(x) === fingerprint(s));
        const existing = byId ?? byFp;
        if (!existing) {
            servers.set(s.id, { ...s, models: [...(s.models || [])] });
            return;
        }
        const merged = {
            ...existing,
            ...s,
            id: existing.id,
            apiKey: (s.apiKey || '').trim() ? s.apiKey : existing.apiKey,
            baseUrl: (s.baseUrl || '').trim() ? s.baseUrl : existing.baseUrl,
            models: Array.from(new Set([...(existing.models || []), ...(s.models || [])])),
            numCtx: s.numCtx && s.numCtx > 0 ? s.numCtx : existing.numCtx,
            forceJson: s.forceJson === true || existing.forceJson === true,
            embeddingModel: s.embeddingModel || existing.embeddingModel,
            enabled: s.enabled !== false && existing.enabled !== false,
        };
        if (byFp && byFp.id !== existing.id) {
            servers.delete(byFp.id);
        }
        servers.set(existing.id, merged);
    };
    for (const s of a.servers || [])
        upsert(s);
    for (const s of b.servers || [])
        upsert(s);
    const list = [...servers.values()];
    const mcpById = new Map();
    for (const m of [...(a.mcpServers || []), ...(b.mcpServers || [])]) {
        mcpById.set(m.id, { ...(mcpById.get(m.id) || {}), ...m });
    }
    const preferActive = (state) => {
        if (state.activeServerId && list.some(s => s.id === state.activeServerId)) {
            const srv = list.find(s => s.id === state.activeServerId);
            const model = state.activeModel && srv.models.includes(state.activeModel)
                ? state.activeModel
                : srv.models[0] ?? null;
            return { serverId: state.activeServerId, model };
        }
        return { serverId: null, model: null };
    };
    // Prefer current profile active (a), then b, then first usable.
    const fromA = preferActive(a);
    const fromB = preferActive(b);
    const activeServerId = fromA.serverId || fromB.serverId || list[0]?.id || null;
    let activeModel = fromA.model || fromB.model || list[0]?.models[0] || null;
    if (activeServerId) {
        const srv = list.find(s => s.id === activeServerId);
        if (srv && activeModel && !srv.models.includes(activeModel)) {
            activeModel = srv.models[0] ?? null;
        }
    }
    return {
        servers: list,
        activeServerId,
        activeModel,
        mcpServers: [...mcpById.values()],
    };
}
//# sourceMappingURL=aiSettingsStore.js.map