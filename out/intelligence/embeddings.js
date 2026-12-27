"use strict";
/**
 * Provider embeddings (OpenAI-compatible /embeddings).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.setEmbeddingsSettingsStore = setEmbeddingsSettingsStore;
exports.embedTexts = embedTexts;
exports.embeddingsEndpoint = embeddingsEndpoint;
exports.hasEmbeddingsEndpoint = hasEmbeddingsEndpoint;
const agentPrefs_1 = require("../settings/agentPrefs");
const aiSecrets_1 = require("../settings/aiSecrets");
let settingsStore;
function setEmbeddingsSettingsStore(store) {
    settingsStore = store;
}
async function embedTexts(texts) {
    if (!texts.length)
        return [];
    const cfg = embeddingsEndpoint();
    if (!cfg)
        return texts.map(() => []);
    const res = await fetch(`${cfg.base}/embeddings`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
        },
        body: JSON.stringify({
            model: cfg.model,
            input: texts,
        }),
    });
    if (!res.ok) {
        const err = await res.text().catch(() => '');
        throw new Error(`embeddings failed: ${res.status} ${err.slice(0, 200)}`);
    }
    const json = (await res.json());
    const data = json.data ?? [];
    const ordered = [...data].sort((a, b) => a.index - b.index);
    return texts.map((_, i) => ordered[i]?.embedding ?? []);
}
/**
 * Endpoint for /embeddings. Only `codeforge.ai.embeddingBaseUrl` counts: the chat server is never
 * used for embeddings by default, because it has one slot and embeddings would take it from the
 * first turn. A value equal to the chat server's base URL is also refused. Null = no embeddings
 * (the retrieve stays lexical).
 */
function embeddingsEndpoint() {
    let embeddingBase = '';
    let embeddingModel = '';
    try {
        embeddingBase = normalizeBase((0, agentPrefs_1.readAiPref)('embeddingBaseUrl', ''));
        embeddingModel = (0, agentPrefs_1.readAiPref)('embeddingModel', '');
    }
    catch {
        return null;
    }
    if (!embeddingBase)
        return null;
    if (embeddingBase === normalizeBase(chatBaseUrl()))
        return null;
    const state = settingsStore?.getState();
    const active = state?.servers?.find(s => s.id === state.activeServerId) ?? state?.servers?.[0];
    const model = embeddingModel || active?.embeddingModel || guessEmbeddingModel(active?.kind ?? 'openai');
    return {
        base: embeddingBase,
        apiKey: (0, aiSecrets_1.cachedEmbeddingApiKey)(),
        model,
    };
}
function hasEmbeddingsEndpoint() {
    return embeddingsEndpoint() !== null;
}
function normalizeBase(url) {
    return url.trim().replace(/\/$/, '');
}
/** Base URL of the chat server (the active server in settings, else codeforge.ai.baseUrl). */
function chatBaseUrl() {
    const state = settingsStore?.getState();
    const active = state?.servers?.find(s => s.id === state.activeServerId) ?? state?.servers?.[0];
    if (active)
        return active.baseUrl || defaultBase(active.kind);
    return (0, agentPrefs_1.readAiPref)('baseUrl', '') || defaultBase((0, agentPrefs_1.readAiPref)('provider', 'openai'));
}
function defaultBase(provider) {
    switch (provider) {
        case 'anthropic':
            return 'https://api.anthropic.com/v1';
        case 'ollama':
            return 'http://127.0.0.1:11434/v1';
        case 'lmstudio':
            return 'http://127.0.0.1:1234/v1';
        case 'openrouter':
            return 'https://openrouter.ai/api/v1';
        default:
            return 'https://api.openai.com/v1';
    }
}
function guessEmbeddingModel(provider) {
    if (provider === 'ollama')
        return 'nomic-embed-text';
    return 'text-embedding-3-small';
}
//# sourceMappingURL=embeddings.js.map