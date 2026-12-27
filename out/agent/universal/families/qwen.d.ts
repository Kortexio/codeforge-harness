/**
 * Qwen / Hermes family (`<tool_call>` + `<function=…>` + `<parameter=…>`, or JSON inside
 * `<tool_call>`). Wraps the existing `xmlToolCalls.ts` (not modified) and adds the broken
 * variants the survey calls out: merged tags missing the leading `<`, and a bare
 * `<parameter=…>` block with no `<tool_call>`/`<function=…>` wrapper at all.
 */
import type { GrammarParser } from './types';
export declare const qwenParser: GrammarParser;
