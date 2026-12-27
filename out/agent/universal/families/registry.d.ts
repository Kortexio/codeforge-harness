/**
 * Orchestrates the per-family grammar parsers: picks which families to try (from the caller's
 * `ModelFamilyProfile.grammars`, Fase 1's `modelFamily.ts` — not a dependency of this file, the
 * caller resolves the profile and passes the family id list in), applies the shared safety
 * gates each parser already implements (`families/safety.ts`: code-fence masking, known-tool
 * filtering), searches an optional `reasoning_content` side channel (Kimi/DeepSeek-R1 are known
 * to leak markup there), and never promotes anything when the provider already sent native
 * `tool_calls` for this turn (pi-tool-repair's "don't duplicate" gate).
 */
import type { FamilyRepairEvent, GrammarParser, LiftedToolCall } from './types';
/** Every known family parser, in no particular priority order (callers pick a subset by id). */
export declare const ALL_GRAMMAR_PARSERS: GrammarParser[];
export interface RecoverToolCallsInput {
    /** Assistant visible-text content for this turn. */
    text: string;
    /** `reasoning_content` / `reasoning` side channel, when the provider sends one separately. */
    reasoningText?: string;
    /** Tool names actually offered this turn; empty/absent disables the known-tool filter. */
    toolNames: ReadonlySet<string>;
    /** True when the provider already returned native `tool_calls` for this turn. */
    hasNativeToolCalls: boolean;
    /** Family ids to try, in priority order (from `ModelFamilyProfile.grammars`). */
    families: readonly string[];
    /** `recover` promotes matches to real tool_calls; `strip` only removes the markup. */
    mode?: 'recover' | 'strip';
}
export interface RecoverToolCallsResult {
    calls: LiftedToolCall[];
    cleanedText: string;
    cleanedReasoningText: string | undefined;
    events: FamilyRepairEvent[];
}
export declare function recoverToolCalls(input: RecoverToolCallsInput): RecoverToolCallsResult;
