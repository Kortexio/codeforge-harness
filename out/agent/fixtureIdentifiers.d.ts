/**
 * Extract camelCase / PascalCase / snake_case symbols and multi-segment paths
 * from fixture and task text. Used to keep learned harness notes from naming
 * benchmark-specific identifiers.
 */
export declare function extractIdentifiersFromText(text: string): string[];
/** Walk files under roots and collect identifiers. Non-files are skipped. */
export declare function extractIdentifiersFromFiles(filePaths: string[]): string[];
/** Recursively list text-like files under a directory. */
export declare function listTextFiles(root: string, max?: number): string[];
/** First token from `tokens` that appears in `text` (case-sensitive whole-token / path). */
export declare function firstMatchingToken(text: string, tokens: string[]): string | undefined;
