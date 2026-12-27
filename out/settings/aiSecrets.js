"use strict";
/**
 * SecretStorage for API keys and MCP sensitive fields (not in settings.json / webview).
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
exports.MASKED_SECRET = void 0;
exports.cachedEmbeddingApiKey = cachedEmbeddingApiKey;
exports.loadEmbeddingApiKey = loadEmbeddingApiKey;
exports.saveEmbeddingApiKey = saveEmbeddingApiKey;
exports.loadServerSecrets = loadServerSecrets;
exports.persistServerSecret = persistServerSecret;
exports.loadMcpSecrets = loadMcpSecrets;
exports.keepStoredSecret = keepStoredSecret;
exports.keepStoredRecord = keepStoredRecord;
exports.persistMcpSecrets = persistMcpSecrets;
exports.maskStateForWebview = maskStateForWebview;
exports.migrateLegacySecretsToStorage = migrateLegacySecretsToStorage;
const vscode = __importStar(require("vscode"));
exports.MASKED_SECRET = '••••••••';
function serverKey(id) {
    return `codeforge.ai.server.${id}.apiKey`;
}
function mcpApiKeyKey(id) {
    return `codeforge.ai.mcp.${id}.apiKey`;
}
function mcpEnvKey(id) {
    return `codeforge.ai.mcp.${id}.env`;
}
function mcpHeadersKey(id) {
    return `codeforge.ai.mcp.${id}.headers`;
}
const EMBEDDING_KEY = 'codeforge.ai.embeddingApiKey';
let embeddingApiKeyCache = '';
function cachedEmbeddingApiKey() {
    return embeddingApiKeyCache;
}
async function loadEmbeddingApiKey(context) {
    const stored = (await context.secrets.get(EMBEDDING_KEY))?.trim() ?? '';
    if (stored) {
        embeddingApiKeyCache = stored;
        return stored;
    }
    const legacy = (vscode.workspace.getConfiguration('codeforge.ai').get('embeddingApiKey') ?? '').trim();
    if (legacy) {
        await context.secrets.store(EMBEDDING_KEY, legacy);
        embeddingApiKeyCache = legacy;
        return legacy;
    }
    embeddingApiKeyCache = '';
    return '';
}
async function saveEmbeddingApiKey(context, apiKey) {
    const trimmed = apiKey.trim();
    if (!trimmed || trimmed === exports.MASKED_SECRET) {
        return;
    }
    await context.secrets.store(EMBEDDING_KEY, trimmed);
    embeddingApiKeyCache = trimmed;
}
async function loadServerSecrets(context, servers) {
    const out = [];
    for (const s of servers) {
        const stored = await context.secrets.get(serverKey(s.id));
        out.push({
            ...s,
            apiKey: stored ?? s.apiKey,
        });
    }
    return out;
}
async function persistServerSecret(context, serverId, apiKey) {
    const key = serverKey(serverId);
    const trimmed = (apiKey ?? '').trim();
    if (!trimmed || trimmed === exports.MASKED_SECRET)
        return;
    await context.secrets.store(key, trimmed);
}
async function loadMcpSecrets(context, servers) {
    const out = [];
    for (const m of servers) {
        const [apiKey, envJson, headersJson] = await Promise.all([
            context.secrets.get(mcpApiKeyKey(m.id)),
            context.secrets.get(mcpEnvKey(m.id)),
            context.secrets.get(mcpHeadersKey(m.id)),
        ]);
        let env = m.env;
        let headers = m.headers;
        try {
            if (envJson)
                env = JSON.parse(envJson);
        }
        catch {
            /* keep inline */
        }
        try {
            if (headersJson)
                headers = JSON.parse(headersJson);
        }
        catch {
            /* keep inline */
        }
        out.push({
            ...m,
            apiKey: apiKey ?? m.apiKey,
            env,
            headers,
        });
    }
    return out;
}
function keepStoredSecret(incoming, previous) {
    if (incoming == null || incoming === exports.MASKED_SECRET)
        return previous;
    return incoming;
}
function keepStoredRecord(incoming, previous) {
    if (!incoming)
        return previous;
    const out = { ...(previous ?? {}) };
    for (const [key, value] of Object.entries(incoming)) {
        if (value === exports.MASKED_SECRET) {
            if (previous?.[key] != null)
                out[key] = previous[key];
            continue;
        }
        out[key] = value;
    }
    return out;
}
function recordHasMaskedValue(record) {
    return Object.values(record ?? {}).some(value => value === exports.MASKED_SECRET);
}
async function persistMcpSecrets(context, server) {
    const api = (server.apiKey ?? '').trim();
    if (api && api !== exports.MASKED_SECRET) {
        await context.secrets.store(mcpApiKeyKey(server.id), api);
    }
    if (server.env && Object.keys(server.env).length && !recordHasMaskedValue(server.env)) {
        await context.secrets.store(mcpEnvKey(server.id), JSON.stringify(server.env));
    }
    if (server.headers && Object.keys(server.headers).length && !recordHasMaskedValue(server.headers)) {
        await context.secrets.store(mcpHeadersKey(server.id), JSON.stringify(server.headers));
    }
}
function maskStateForWebview(item) {
    const next = { ...item };
    if (next.apiKey?.trim()) {
        next.apiKey = exports.MASKED_SECRET;
    }
    if (next.env) {
        const env = {};
        for (const [k, v] of Object.entries(next.env)) {
            env[k] = secretLikeKey(k) && v?.trim() ? exports.MASKED_SECRET : v;
        }
        next.env = env;
    }
    if (next.headers) {
        const headers = {};
        for (const [k, v] of Object.entries(next.headers)) {
            headers[k] = /authorization|token|secret|api-key/i.test(k) && v?.trim() ? exports.MASKED_SECRET : v;
        }
        next.headers = headers;
    }
    return next;
}
function secretLikeKey(k) {
    return /secret|token|password|api[_-]?key|authorization/i.test(k);
}
/** One-time migration from plaintext settings / globalState into SecretStorage. */
async function migrateLegacySecretsToStorage(context, state) {
    const flag = 'codeforge.ai.secretsMigrated.v1';
    if (context.globalState.get(flag))
        return;
    for (const s of state.servers) {
        if (s.apiKey?.trim()) {
            await context.secrets.store(serverKey(s.id), s.apiKey.trim());
        }
    }
    for (const m of state.mcpServers) {
        await persistMcpSecrets(context, m);
    }
    const cfg = vscode.workspace.getConfiguration('codeforge.ai');
    const legacyKey = (cfg.get('apiKey') ?? '').trim();
    if (legacyKey && state.servers[0]) {
        await context.secrets.store(serverKey(state.servers[0].id), legacyKey);
    }
    await context.globalState.update(flag, true);
}
//# sourceMappingURL=aiSecrets.js.map