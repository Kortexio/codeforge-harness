/**
 * `edit` tool core: exact old_string → new_string with tolerant match tiers.
 * Pure — the bridge does the file IO.
 *
 * Match order (opencode-inspired):
 * 1. Exact (after CRLF normalization / LF view)
 * 2. Unicode-normalized (smart quotes, dashes, NBSP)
 * 3. Line-wise ignoring trailing whitespace
 * 4. Indent-tolerant (tabs vs spaces / indent depth) when exactly one match
 * 5. Similar window (unique, not replace_all): context lines keep the file's bytes
 */
export type EditStrategy = 'exact' | 'similar';
export type EditResult = {
    ok: true;
    text: string;
    count: number;
    firstLine: number;
    lastLine?: number;
    alreadyApplied?: boolean;
    strategy?: EditStrategy;
    score?: number;
} | {
    ok: false;
    error: string;
};
/** Starting thresholds for the similar window. Tuned against edit-miss fixtures. */
export declare const SIMILAR_MIN_AVG = 0.85;
export declare const SIMILAR_MIN_LINE = 0.6;
export declare const SIMILAR_MARGIN = 0.1;
export declare const SIMILAR_SINGLE_MIN = 0.9;
export declare const SIMILAR_SINGLE_MIN_CHARS = 15;
export type ApplyEditOptions = {
    /** Profile knob `mutations.similarEditMatch`. Default true. */
    similar?: boolean;
};
/** `  12|code` prefixes copied from read output. Strips per line when most non-empty lines carry the prefix. */
export declare function stripReadLineNumbers(s: string): string;
/** True when stripReadLineNumbers would change the text. */
export declare function readLinePrefixStripped(raw: string): boolean;
/** Typographic quote / dash / space variants → ASCII. */
export declare function normalizeForMatch(value: string): string;
/** The 3 file lines closest to the first meaningful line of old_string. */
export declare function closestLines(fileText: string, oldString: string, n?: number): string[];
/**
 * Numbered window around the best-matching line (read-tool format: `  N|text`).
 * Includes `radius` lines before the match and after the old_string span.
 */
export declare function closestWindow(fileText: string, oldString: string, radius?: number): string;
/**
 * Build the replacement for a similar-window hit.
 * Lines unchanged between old_string and new_string keep the file's text.
 * Changed lines are reindented onto the file's indent.
 */
export declare function mergeContextLines(fileLines: string[], oldLines: string[], newLines: string[]): string;
/** Best same-length window average, even when it is below the accept threshold. 0 when there is nothing to score. */
export declare function bestSimilarScore(fileText: string, oldString: string): number;
/** First `limit` lines of a file in read-tool numbered format. */
export declare function numberedExcerpt(fileText: string, limit?: number): string;
/**
 * Re-indent new_string so its structure matches old_string but base indent matches the file region.
 */
export declare function reindentToFile(fileRegion: string, oldString: string, newString: string): string;
export declare function applyEdit(fileText: string, oldStringRaw: string, newStringRaw: string, replaceAll?: boolean, opts?: ApplyEditOptions): EditResult;
/** Sentence appended to a successful edit when the similar window was the match. */
export declare function similarEditNote(result: EditResult): string;
/** Numbered excerpt around the edit so the model sees the result without another read. */
export declare function excerptAround(text: string, firstLine: number, newString: string, context?: number): string;
