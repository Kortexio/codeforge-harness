/**
 * Build/test commands and output across toolchains. Pure — no vscode.
 * One table per concern so no stack gets special treatment in the callers.
 */
export declare function isBuildOrTestCommand(command: unknown): boolean;
export declare function isTestCommand(command: unknown): boolean;
export declare function isErrorLine(line: string): boolean;
/** Final count / pass-fail summary lines (safe to keep when exit 0). */
export declare function isSummaryLine(line: string): boolean;
/** Lines a build/test run must never lose when clipped: errors, failures and the summary. */
export declare function isSignalLine(line: string): boolean;
/**
 * True when output looks like a compiler/test log that should keep its signal lines.
 * Generic JSON/CLI dumps often contain the word "error", so one weak line is not enough.
 */
export declare function looksLikeBuildTestOutput(text: string): boolean;
/** Error/failure lines from build or test output, deduplicated, capped at `limit`. */
export declare function extractBuildErrorLines(output: string, limit?: number): string[];
