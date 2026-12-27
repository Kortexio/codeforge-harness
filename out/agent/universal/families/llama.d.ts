/**
 * Llama 3.1 / 3.2 / 3.3 / 4, `<|python_tag|>` prefix (llama3_json / llama3_pythonic). Body is
 * either a JSON object (`{"name": …, "parameters": {…}}`) or a pythonic call
 * (`func_name(key="value", n=1)`). Llama 3.2 sometimes emits the call with no start token at
 * all — that bare-JSON case is already covered by the generic prose-JSON path in
 * `toolCallParsing.ts`, so this parser only handles the tagged form.
 */
import type { GrammarParser } from './types';
export declare function splitTopLevel(args: string): string[];
export declare function parsePythonLiteral(raw: string): unknown;
export declare function parsePythonicArgs(argsStr: string): Record<string, unknown> | undefined;
export declare const llamaParser: GrammarParser;
