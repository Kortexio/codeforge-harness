"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveContextWindow = resolveContextWindow;
// Note: `contextWindowFromModelsList`, `effectiveContextBudget` and `shouldProbeLlamaSlots` are
// already exported at the package root via `export * from './llamaSlots'` — not re-exported
// again here, to avoid a duplicate-export collision at `packages/agent-harness/src/index.ts`.
const llamaSlots_1 = require("../llamaSlots");
function resolveContextWindow(input) {
    const generic = input.modelsListBody ? (0, llamaSlots_1.contextWindowFromModelsList)(input.modelsListBody) : undefined;
    if (generic) {
        const caps = { parallel: 1, slotContext: generic, kvUnified: true };
        return { contextWindow: generic, effectiveBudget: (0, llamaSlots_1.effectiveContextBudget)(input.configured, caps), source: 'models-list' };
    }
    if ((0, llamaSlots_1.shouldProbeLlamaSlots)(input.baseUrl)) {
        const slotsCaps = input.slotsBody ? (0, llamaSlots_1.parseLlamaSlots)(input.slotsBody) : undefined;
        const statusCaps = !slotsCaps && input.modelStatusBody ? (0, llamaSlots_1.parseModelStatusArgs)(input.modelStatusBody, input.modelId) : undefined;
        const caps = slotsCaps ?? statusCaps;
        if (caps) {
            return {
                contextWindow: caps.slotContext,
                effectiveBudget: (0, llamaSlots_1.effectiveContextBudget)(input.configured, caps),
                source: slotsCaps ? 'llama-slots' : 'model-status-args',
            };
        }
    }
    return { contextWindow: undefined, effectiveBudget: input.configured, source: 'configured' };
}
//# sourceMappingURL=contextWindow.js.map