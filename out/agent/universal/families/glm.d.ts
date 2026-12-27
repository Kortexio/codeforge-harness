/**
 * Zhipu/Z.ai GLM-4.5 / 4.6 / 4.7 / 5: `<tool_call>name\n<arg_key>k</arg_key><arg_value>v</arg_value>…</tool_call>`.
 * Zero-arg calls (`<tool_call>get_current_date</tool_call>`) and same-line name+args are valid.
 * Values are plain text by default; a value that looks like JSON (object/array/number/bool) is
 * parsed so numeric/boolean/array arguments round-trip.
 */
import type { GrammarParser } from './types';
export declare const glmParser: GrammarParser;
