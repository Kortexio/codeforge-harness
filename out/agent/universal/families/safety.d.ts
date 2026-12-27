/**
 * Shared safety gates for grammar parsers (pi-tool-repair survey, "Design implications").
 * Every family parser is built on top of these so the travas are uniform, not per-parser.
 */
import type { LiftedToolCall } from './types';
/** Fenced code block spans (``` … ```), so a marker shown as an example is not executed. */
export declare function codeFenceRanges(text: string): Array<[number, number]>;
/**
 * Blank the interior of fenced code blocks (keep newlines, same length) so family regexes
 * run safely against the result: a match found here is guaranteed to be outside any fence,
 * and its indices/groups are identical to the original text (masking never shifts positions).
 */
export declare function maskCodeFences(text: string): string;
/** Only keep calls whose name is one of the tools actually sent this turn. */
export declare function requireKnownTool(calls: LiftedToolCall[], toolNames: ReadonlySet<string>): LiftedToolCall[];
/** Remove a slice of the original text (by index/length found against the masked text). */
export declare function removeSpan(text: string, start: number, length: number): string;
/**
 * Remove spans in descending order so earlier indices stay valid while later ones are cut.
 */
export declare function removeSpans(text: string, spans: Array<[number, number]>): string;
/**
 * Extract one balanced `{ … }` object starting at `text[openIndex] === '{'`, honoring quoted
 * strings (so a `}` inside a string value does not close early). Returns the substring
 * including both braces and the index right after the closing brace, or undefined if the
 * object never closes.
 */
export declare function extractBalancedBraces(text: string, openIndex: number): {
    json: string;
    endIndex: number;
} | undefined;
/** Same as `extractBalancedBraces`, for a `[ … ]` array. */
export declare function extractBalancedBrackets(text: string, openIndex: number): {
    json: string;
    endIndex: number;
} | undefined;
