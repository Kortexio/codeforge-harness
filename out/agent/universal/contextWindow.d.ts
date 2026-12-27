/**
 * Generic-first context-window resolution: `contextWindowFromModelsList` (in `llamaSlots.ts`)
 * already reads provider-agnostic `/models` fields (`meta.n_ctx`, `context_length`,
 * `max_model_len`, `max_context_length`) with no llama.cpp-specific logic — that part of the
 * plan's "generic contextWindow.ts" was already satisfied. This module is the single entry
 * point that tries the generic `/models` fields first and only falls back to llama.cpp's
 * `/slots` probe (self-hosted-only, gated by `shouldProbeLlamaSlots`) when the generic lookup
 * comes back empty, so callers (the Fase 2 health check, the harness context budget) do not
 * need to know about the llama.cpp-specific path at all for non-llama.cpp providers.
 */
export interface ResolveContextWindowInput {
    baseUrl: string;
    modelId: string;
    /** Response body of `GET /models` (or `/v1/models`), when available. */
    modelsListBody?: unknown;
    /** Response body of `GET /slots`, when the caller already probed it. */
    slotsBody?: unknown;
    /** Response body of a router's model-status endpoint, as a last-resort fallback. */
    modelStatusBody?: unknown;
    /** Last-resort stored value when the live server has not reported a window. */
    configured?: number;
}
export type ContextWindowSource = 'models-list' | 'llama-slots' | 'model-status-args' | 'configured';
export interface ResolveContextWindowResult {
    contextWindow: number | undefined;
    effectiveBudget: number | undefined;
    source: ContextWindowSource;
}
export declare function resolveContextWindow(input: ResolveContextWindowInput): ResolveContextWindowResult;
