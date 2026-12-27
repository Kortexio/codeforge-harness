/**
 * Gemma 4 marker (`<|tool_call>call:Name{args}<tool_call|>`, llama.cpp #22786 / #21680).
 * The argument body is frequently not valid JSON (fused braces, e.g. `{count` or a bare `$`
 * where a key was expected) — that is not a grammar problem, it is the truncated/garbled-JSON
 * case the existing retry path already handles. This parser recovers the call shape and tries
 * a couple of light JSON repairs; if the body still does not parse, it returns the call with a
 * `__invalidJson` sentinel so `schemaRepair` rejects it and the caller retries with the error,
 * instead of silently guessing arguments.
 */
import type { GrammarParser } from './types';
export declare const gemma4Parser: GrammarParser;
