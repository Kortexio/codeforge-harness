/**
 * Same-path search cap. Exact-string query reuse lives in the loop; this catches
 * a growing `a|b|c` walk on one file after compact dropped the body.
 */
export declare const SEARCH_SAME_PATH_MAX = 3;
export declare const SEARCH_PATH_REPEAT_REFUSAL: string;
export declare function searchPatternTokens(pattern: string): string[];
/** True when `next` is the same query, a token superset, or a string extension of `previous`. */
export declare function isRedundantSearchPattern(previous: string, next: string): boolean;
export type SearchRepeatState = {
    decide(pathKey: string, pattern: string): 'ok' | 'refuse';
    record(pathKey: string, pattern: string): void;
    resetPath(pathKey: string): void;
};
export declare function createSearchRepeatState(maxPerPath?: number): SearchRepeatState;
