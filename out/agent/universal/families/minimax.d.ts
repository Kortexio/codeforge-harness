/**
 * Anthropic-style `<invoke name="…"><parameter name="…">v</parameter></invoke>` XML, leaked by
 * MiniMax M1 / M2.1 / M2.5 / M2.7 / M3 (wrapped in `<minimax:tool_call>`) and by Claude via
 * OpenRouter (bare, no wrapper) or generic OpenAI-compat proxies. MiniMax M2 also has a
 * malformed variant that drops every `<` / `</` angle bracket
 * (`invoke name="x">` … `parameter name="y">val parameter>`); repaired before parsing.
 */
import type { GrammarParser } from './types';
export declare const minimaxParser: GrammarParser;
