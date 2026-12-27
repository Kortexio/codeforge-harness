"use strict";
/**
 * Read llama.cpp server slot layout (parallel + per-slot context).
 * Router: GET /slots?model=id. Direct server: GET /slots.
 * Fallback: --parallel / --ctx-size / --kv-unified on the model status args.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.serverRoot = serverRoot;
exports.shouldProbeLlamaSlots = shouldProbeLlamaSlots;
exports.parseLlamaSlots = parseLlamaSlots;
exports.capsFromArgs = capsFromArgs;
exports.parseModelStatusArgs = parseModelStatusArgs;
exports.contextWindowFromModelsList = contextWindowFromModelsList;
exports.effectiveContextBudget = effectiveContextBudget;
exports.formatLlamaSlotsLine = formatLlamaSlotsLine;
exports.llamaSlotsProbed = llamaSlotsProbed;
exports.cachedLlamaSlots = cachedLlamaSlots;
exports.clearLlamaSlotCache = clearLlamaSlotCache;
exports.refreshLlamaSlots = refreshLlamaSlots;
const CLOUD_HOST = /(?:^|\.)(?:api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.x\.ai|openrouter\.ai)(?::\d+)?$/i;
function serverRoot(baseUrl) {
    return baseUrl.replace(/\/+$/, '').replace(/\/v1$/i, '');
}
function shouldProbeLlamaSlots(baseUrl) {
    try {
        const host = new URL(baseUrl).host;
        return !CLOUD_HOST.test(host);
    }
    catch {
        return false;
    }
}
function parseLlamaSlots(body) {
    if (!Array.isArray(body) || body.length === 0)
        return undefined;
    const ctxs = [];
    for (const row of body) {
        const n = Number(row?.n_ctx);
        if (Number.isFinite(n) && n > 0)
            ctxs.push(n);
    }
    if (!ctxs.length)
        return undefined;
    return {
        parallel: body.length,
        slotContext: Math.min(...ctxs),
        // /slots reports n_ctx per slot; kv-unified is only known from argv.
        kvUnified: false,
    };
}
function flagValue(args, name) {
    const i = args.indexOf(name);
    if (i >= 0 && i + 1 < args.length && !args[i + 1].startsWith('--')) {
        return args[i + 1];
    }
    const prefix = `${name}=`;
    const hit = args.find(a => a.startsWith(prefix));
    return hit ? hit.slice(prefix.length) : undefined;
}
function positiveInt(raw) {
    if (!raw)
        return undefined;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
}
/** llama-server argv, or the same flags from a router model status.args list. */
function capsFromArgs(args) {
    const parallel = positiveInt(flagValue(args, '--parallel')) ?? 1;
    const ctx = positiveInt(flagValue(args, '--ctx-size'));
    if (!ctx)
        return undefined;
    const kvUnified = args.includes('--kv-unified');
    const slotContext = kvUnified ? ctx : Math.max(1, Math.floor(ctx / parallel));
    return { parallel, slotContext, kvUnified };
}
function parseModelStatusArgs(body, modelId) {
    const data = body?.data;
    if (!Array.isArray(data))
        return undefined;
    const row = data.find(m => m?.id === modelId);
    const args = row?.status?.args;
    if (!Array.isArray(args) || !args.every(a => typeof a === 'string'))
        return undefined;
    return capsFromArgs(args);
}
/**
 * Context window from an OpenAI-compat / llama.cpp `/models` (or `/v1/models`) body.
 * Prefers meta.n_ctx (llama.cpp); also accepts common vLLM / gateway fields.
 * Returns the largest reported window (≥ 2048), or undefined when absent.
 */
function contextWindowFromModelsList(body) {
    if (!body || typeof body !== 'object')
        return undefined;
    const root = body;
    const rows = Array.isArray(root.data)
        ? root.data
        : Array.isArray(root.models)
            ? root.models
            : [];
    const values = [];
    for (const row of rows) {
        if (!row || typeof row !== 'object')
            continue;
        const r = row;
        const meta = r.meta && typeof r.meta === 'object' ? r.meta : undefined;
        const candidates = [
            meta?.n_ctx,
            meta?.context_length,
            r.n_ctx,
            r.context_length,
            r.max_model_len,
            r.max_context_length,
        ];
        for (const c of candidates) {
            const n = Number(c);
            if (Number.isFinite(n) && n >= 2048) {
                values.push(Math.floor(n));
            }
        }
    }
    if (!values.length)
        return undefined;
    return Math.max(...values);
}
/**
 * Live server window is the source of truth. A stored setting is only used when
 * the server has not reported a window yet.
 */
function effectiveContextBudget(configured, caps) {
    if (caps && caps.slotContext > 0)
        return caps.slotContext;
    if (!configured || configured <= 0)
        return undefined;
    return configured;
}
function formatLlamaSlotsLine(model, caps, _configured) {
    const unified = caps.kvUnified ? ', kv-unified' : '';
    return `Llama.cpp slots: ${model} parallel=${caps.parallel} n_ctx=${caps.slotContext}${unified}`;
}
let cache;
function llamaSlotsProbed(serverId, model) {
    return !!cache && cache.serverId === serverId && cache.model === model;
}
function cachedLlamaSlots(serverId, model) {
    if (cache && cache.serverId === serverId && cache.model === model)
        return cache.caps;
    return undefined;
}
function clearLlamaSlotCache() {
    cache = undefined;
}
async function getJson(url, apiKey, signal) {
    const res = await fetch(url, {
        method: 'GET',
        signal,
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
    }
    return res.json();
}
async function refreshLlamaSlots(opts) {
    if (!opts.model || !shouldProbeLlamaSlots(opts.baseUrl)) {
        return undefined;
    }
    const root = serverRoot(opts.baseUrl);
    const v1 = opts.baseUrl.replace(/\/+$/, '');
    const signal = AbortSignal.timeout(opts.timeoutMs ?? 8000);
    let caps;
    try {
        const slots = await getJson(`${root}/slots?model=${encodeURIComponent(opts.model)}`, opts.apiKey, signal);
        caps = parseLlamaSlots(slots);
    }
    catch {
        caps = undefined;
    }
    if (!caps) {
        try {
            const modelsUrl = /\/v1$/i.test(v1) ? `${v1}/models` : `${root}/v1/models`;
            const models = await getJson(modelsUrl, opts.apiKey, signal);
            caps = parseModelStatusArgs(models, opts.model);
        }
        catch {
            caps = undefined;
        }
    }
    cache = { serverId: opts.serverId, model: opts.model, caps };
    if (!caps) {
        opts.log?.(`Llama.cpp slots: unavailable for ${opts.model}`);
        return undefined;
    }
    opts.log?.(formatLlamaSlotsLine(opts.model, caps, opts.configuredCtx));
    return caps;
}
//# sourceMappingURL=llamaSlots.js.map