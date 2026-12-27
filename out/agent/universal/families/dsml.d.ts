/**
 * DeepSeek "DSML" XML (V3.2 / V4-Pro / V4-Flash). Three bar variants plus an ASCII-pipe
 * proxy variant: double fullwidth bar (｜｜), single fullwidth bar (｜), no leading bar
 * (`<DSML｜…`), and spaced ASCII pipes (`< | DSML | …`). Outer wrapper is `tool_calls` (V4) or
 * `function_calls` (V3.2), singular or plural. `string="true"` keeps the value as text;
 * `string="false"` means the value is JSON (number/bool/array/object).
 */
import type { GrammarParser } from './types';
export declare const dsmlParser: GrammarParser;
