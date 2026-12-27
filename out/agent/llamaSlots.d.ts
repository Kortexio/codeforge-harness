/**
 * Read llama.cpp server slot layout (parallel + per-slot context).
 * Router: GET /slots?model=id. Direct server: GET /slots.
 * Fallback: --parallel / --ctx-size / --kv-unified on the model status args.
 */
export interface LlamaSlotCaps {
    /** Concurrent sequences the server will accept (--parallel). */
    parallel: number;
    /** Tokens one request may use (slot n_ctx, already split or unified). */
    slotContext: number;
    kvUnified: boolean;
}
export declare function serverRoot(baseUrl: string): string;
export declare function shouldProbeLlamaSlots(baseUrl: string): boolean;
export declare function parseLlamaSlots(body: unknown): LlamaSlotCaps | undefined;
/** llama-server argv, or the same flags from a router model status.args list. */
export declare function capsFromArgs(args: string[]): LlamaSlotCaps | undefined;
export declare function parseModelStatusArgs(body: unknown, modelId: string): LlamaSlotCaps | undefined;
/**
 * Context window from an OpenAI-compat / llama.cpp `/models` (or `/v1/models`) body.
 * Prefers meta.n_ctx (llama.cpp); also accepts common vLLM / gateway fields.
 * Returns the largest reported window (≥ 2048), or undefined when absent.
 */
export declare function contextWindowFromModelsList(body: unknown): number | undefined;
/**
 * Live server window is the source of truth. A stored setting is only used when
 * the server has not reported a window yet.
 */
export declare function effectiveContextBudget(configured: number | undefined, caps: LlamaSlotCaps | undefined): number | undefined;
export declare function formatLlamaSlotsLine(model: string, caps: LlamaSlotCaps, _configured?: number): string;
export declare function llamaSlotsProbed(serverId: string, model: string): boolean;
export declare function cachedLlamaSlots(serverId: string, model: string): LlamaSlotCaps | undefined;
export declare function clearLlamaSlotCache(): void;
export declare function refreshLlamaSlots(opts: {
    serverId: string;
    model: string;
    baseUrl: string;
    apiKey?: string;
    configuredCtx?: number;
    log?: (line: string) => void;
    timeoutMs?: number;
}): Promise<LlamaSlotCaps | undefined>;
