/**
 * Mistral sentinel tokens. Two shapes: `[TOOL_CALLS] [{...}]` (7B v0.3, Nemo, Ministral,
 * Large-2407) and the V11 tokenizer `[TOOL_CALLS]name[CALL_ID]id[ARGS]{...}`, repeated per call.
 */
import type { GrammarParser } from './types';
export declare const mistralParser: GrammarParser;
