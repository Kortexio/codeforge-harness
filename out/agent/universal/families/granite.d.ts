/**
 * IBM Granite 4.0 / 4.1 (+ Nano): Hermes-style `<tool_call>{"name": …, "arguments": …}</tool_call>`,
 * with a known quirk where `arguments` arrives as an escaped JSON *string* instead of an object
 * (the shared Qwen/Hermes parser only unwraps that under `function.arguments`, not the
 * top-level `name`/`arguments` shape Granite uses). Granite 3.3 / 4.0 H-Small instead emit a
 * bare pythonic call (`func(kw=val)`) with no wrapper at all — recovered only when the whole
 * trimmed content is exactly one such call, to avoid matching a sentence that merely mentions
 * a function.
 */
import type { GrammarParser } from './types';
export declare const graniteParser: GrammarParser;
