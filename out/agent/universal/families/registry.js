"use strict";
/**
 * Orchestrates the per-family grammar parsers: picks which families to try (from the caller's
 * `ModelFamilyProfile.grammars`, Fase 1's `modelFamily.ts` — not a dependency of this file, the
 * caller resolves the profile and passes the family id list in), applies the shared safety
 * gates each parser already implements (`families/safety.ts`: code-fence masking, known-tool
 * filtering), searches an optional `reasoning_content` side channel (Kimi/DeepSeek-R1 are known
 * to leak markup there), and never promotes anything when the provider already sent native
 * `tool_calls` for this turn (pi-tool-repair's "don't duplicate" gate).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALL_GRAMMAR_PARSERS = void 0;
exports.recoverToolCalls = recoverToolCalls;
const xmlToolCalls_1 = require("../../xmlToolCalls");
const deepseekR1_1 = require("./deepseekR1");
const dsml_1 = require("./dsml");
const gemma4_1 = require("./gemma4");
const glm_1 = require("./glm");
const granite_1 = require("./granite");
const harmony_1 = require("./harmony");
const kimi_1 = require("./kimi");
const llama_1 = require("./llama");
const minimax_1 = require("./minimax");
const minimaxText_1 = require("./minimaxText");
const mistral_1 = require("./mistral");
const olmo_1 = require("./olmo");
const phi4_1 = require("./phi4");
const qwen_1 = require("./qwen");
/** Every known family parser, in no particular priority order (callers pick a subset by id). */
exports.ALL_GRAMMAR_PARSERS = [
    qwen_1.qwenParser,
    deepseekR1_1.deepseekR1Parser,
    dsml_1.dsmlParser,
    gemma4_1.gemma4Parser,
    harmony_1.harmonyParser,
    mistral_1.mistralParser,
    llama_1.llamaParser,
    kimi_1.kimiParser,
    glm_1.glmParser,
    granite_1.graniteParser,
    minimax_1.minimaxParser,
    minimaxText_1.minimaxTextParser,
    olmo_1.olmoParser,
    phi4_1.phi4Parser,
];
const PARSERS_BY_ID = new Map(exports.ALL_GRAMMAR_PARSERS.map((p) => [p.id, p]));
function recoverToolCalls(input) {
    const mode = input.mode ?? 'recover';
    // pi-tool-repair's primary safety gate: never run grammar recovery when the provider
    // already sent native tool_calls for this turn, to avoid duplicating/conflicting calls.
    if (input.hasNativeToolCalls) {
        return { calls: [], cleanedText: input.text, cleanedReasoningText: input.reasoningText, events: [] };
    }
    const ctx = { toolNames: input.toolNames };
    const events = [];
    let calls = [];
    let cleanedText = input.text;
    let reasoningText = input.reasoningText;
    for (const id of input.families) {
        const parser = PARSERS_BY_ID.get(id);
        if (!parser)
            continue;
        const matchesText = parser.detect(cleanedText);
        const matchesReasoning = !!reasoningText && parser.detect(reasoningText);
        if (!matchesText && !matchesReasoning)
            continue;
        let found = [];
        if (matchesText) {
            const result = parser.parse(cleanedText, ctx);
            if (result.calls.length) {
                found = found.concat(result.calls);
                cleanedText = result.cleanedText;
            }
        }
        if (matchesReasoning && reasoningText) {
            const result = parser.parse(reasoningText, ctx);
            if (result.calls.length) {
                found = found.concat(result.calls);
                reasoningText = result.cleanedText;
            }
        }
        if (!found.length)
            continue;
        events.push({ family: id, mode, recoveredCalls: mode === 'recover' ? found.length : 0, fromReasoning: matchesReasoning && !matchesText });
        if (mode === 'recover')
            calls = calls.concat(found);
        // Grammars are mutually exclusive per turn in practice — once one family matches and
        // is handled, stop trying the rest against the (now cleaned) text.
        break;
    }
    return { calls: (0, xmlToolCalls_1.dedupeIdenticalToolCalls)(calls), cleanedText, cleanedReasoningText: reasoningText, events };
}
//# sourceMappingURL=registry.js.map