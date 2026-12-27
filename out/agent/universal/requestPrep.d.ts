/**
 * Per-family request preparation, run immediately before every provider call (the plan's "the
 * `forModel()` call site today only filters attachments" gap). Three independent concerns:
 *
 * - `sanitizeToolSchemas`: strips `^…$` regex anchors from tool parameter `pattern` strings for
 *   families with a known anchor-bleed bug (Kimi, GLM, MiniMax) — the model has been observed
 *   literally copying the anchors from the schema into output values.
 * - `normalizeToolCallIds`: reshapes replayed tool_call ids into the family's expected id shape
 *   (Kimi `functions.{name}:{idx}`, Mistral's 9-char alphanumeric) so history does not show the
 *   model a foreign id shape and prompt it to imitate something else.
 * - `dropForeignReasoning`: discards `reasoning`/`reasoning_content`/`thinking` from assistant
 *   messages produced by a *different* model family (cross-provider fallback mid-conversation),
 *   mirroring pi-ai's cross-provider handoff rule — keeps tool calls and text, drops reasoning.
 */
import type { ModelFamilyProfile } from './modelFamily';
import type { JsonSchemaObject } from './schemaRepair';
/** Only applied when `profile.anchorBleed` is set — a no-op copy otherwise. */
export declare function sanitizeToolSchemas<T extends {
    function?: {
        parameters?: JsonSchemaObject;
    };
}>(tools: T[], profile: ModelFamilyProfile | undefined): T[];
export interface ToolCallIdLike {
    id: string;
    function: {
        name: string;
    };
}
/** Reshapes ids into the family's expected format; a no-op when the profile declares none. */
export declare function normalizeToolCallIds<T extends ToolCallIdLike>(calls: T[], profile: ModelFamilyProfile | undefined): T[];
export interface ReasoningMsgLike {
    role: string;
    /** Which family produced this assistant turn, when the caller tracks it across fallbacks. */
    modelFamily?: string;
    reasoning?: unknown;
    reasoning_content?: unknown;
    thinking?: unknown;
}
/**
 * Drops reasoning left over from a different model family after a provider/model fallback.
 * A message with no `modelFamily` tag is left untouched (conservative default — nothing to
 * compare against).
 */
export declare function dropForeignReasoning<T extends ReasoningMsgLike>(messages: T[], currentFamily: string | undefined): T[];
