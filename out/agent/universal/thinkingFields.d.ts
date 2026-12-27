/**
 * Format-aware translation of the enable/disable-thinking decision into provider-specific
 * request fields. `llmThinking.ts`'s `shouldEnableThinking`/`shouldDisableThinking` (unchanged)
 * still decide *whether* to think for this round; this module only decides *how to say so* on
 * the wire, per `ModelFamilyProfile.thinkingFormat`.
 *
 * When `format` is `undefined` (model matched no `ModelFamilyProfile`), this falls back to the
 * original Qwen-shaped `llmThinkingRequestFields` so unprofiled models keep today's behavior —
 * `THINKING_MODEL_RE` stays alive purely as that fallback's name heuristic, per the plan.
 */
import { type ThinkingRoundInput } from '../llmThinking';
import type { ThinkingFormat } from './modelFamily';
export declare function thinkingFields(format: ThinkingFormat | undefined, input: ThinkingRoundInput): Record<string, unknown>;
