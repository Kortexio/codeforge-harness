/**
 * Moonshot Kimi K2 / K2-Thinking / K2.6 sentinel tokens. Singular/plural section wrapper
 * variants exist (`tool_call_section_begin` vs `tool_calls_section_begin`). The id format is
 * load-bearing: `functions.{name}:{idx}` — `requestPrep.normalizeToolCallIds` keeps replayed
 * history in this shape so the model does not see OpenAI-style ids and leak again.
 */
import type { GrammarParser } from './types';
export declare const kimiParser: GrammarParser;
