/**
 * Read path helpers: canonicalize keys, parse coverage, rebuild remembered windows for
 * unchanged comparison / ledger, and invalidate after writes. Pure — no vscode.
 * The agent loop always reads from disk; it may prefix `(unchanged since earlier read)`.
 */
/** Whole-file read cap. Above this the body is not returned. */
export declare const READ_WHOLE_FILE_MAX_CHARS = 100000;
/**
 * A `limit` below this is paging, not a range. The window is dropped so a file
 * under the character cap comes back in full (or the cap refusal, with no body).
 */
export declare const READ_MIN_RANGE_LINES = 80;
export declare const ALREADY_READ_REFUSAL = "(already in context \u2014 this file was already read in full this turn)\nThe next tool call must be edit or write. Do not read or search this path again.";
/** The requested lines are still numbered in the prompt. A different range is still allowed. */
export declare function rangeAlreadyReadRefusal(path: string, start: number, end: number): string;
/** True when startLine/offset/limit/endLine name a real range (not a 1-line walk). */
export declare function normalizeReadRange(args: {
    startLine?: unknown;
    offset?: unknown;
    limit?: unknown;
    endLine?: unknown;
}): {
    startLine?: number;
    limit?: number;
    droppedWindow: boolean;
};
/**
 * One read of a file.
 * No range, or a limit below {@link READ_MIN_RANGE_LINES}: the whole file when it fits.
 * A real range (limit ≥ that floor) is returned as asked, even when the file fits,
 * unless `wholeWhenFits` (strong contract): a file under the cap comes back whole
 * and the window is ignored.
 * A file over the cap returns no body unless startLine/limit name one range.
 * The range never includes a next-page hint.
 */
export declare function formatFileRead(input: {
    path: string;
    text: string;
    startLine?: number;
    limit?: number;
    /** Strong contract: ignore a paging window when the file fits the character cap. */
    wholeWhenFits?: boolean;
}): string;
/** True when the read result is the entire file, not a range and not a cap refusal. */
export declare function readCoversWholeFile(output: string): boolean;
/**
 * The numbered body is still the whole file. A compact clip keeps the `FILE … 1-N/N`
 * header and is not intact.
 */
export declare function readBodyIntact(output: string): boolean;
export interface ReadContextMessage {
    role: string;
    name?: string;
    content?: unknown;
    tool_calls?: Array<{
        function: {
            name: string;
            arguments: string;
        };
    }>;
}
/**
 * True when the prompt still holds an unclipped whole-file read of one of `pathKeys`.
 * A later write/edit/delete/rename of that path clears it. A clipped compact body does not count.
 */
export declare function wholeReadIntactFor(messages: ReadContextMessage[], pathKeys: string[]): boolean;
/**
 * True when every requested line is still present, unclipped, in a read result for `pathKeys`.
 * The end is capped at the file total carried by those results. A later write/edit clears the spans.
 */
export declare function rangeStillInContext(messages: ReadContextMessage[], pathKeys: string[], start: number, end: number): boolean;
/** Canonical relative path key (slash-normalized, lowercased). */
export declare function canonicalizePathKey(raw: string): string;
/** Parse `FILE path lines a-b/total` from read tool output. */
export declare function parseReadCoverage(output: string): {
    start: number;
    end: number;
    total: number;
} | undefined;
/** Numbered lines (`  12|text`) from a read output. */
export declare function parseNumberedLines(output: string): Map<number, string>;
/**
 * Rebuild the requested window from cached read outputs (keys `readwin:<path>@<start>@<limit>`).
 * Returns undefined when any requested line is missing — the caller then reads from disk.
 */
export declare function rememberedReadWindow(cache: Map<string, string>, pathKeys: string[], start: number, limit: number): string | undefined;
/** Drop remembered reads/lists for paths that changed on disk. */
export declare function invalidatePaths(cache: Map<string, string>, readPathsSeen: Set<string>, readMaxEnd: Map<string, number>, keys: Iterable<string>): void;
/** Path aliases for card-driven repos where `C01.md` and `docs/C01.md` are the same file. */
export declare function readAliasesFor(pathKey: string): string[];
