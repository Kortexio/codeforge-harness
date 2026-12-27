/**
 * Data clipping with explicit markers. Instructions are never clipped (see governance);
 * data (tool output, file bodies, history) may be, but always says what was left out.
 * Pure — no vscode.
 */
import { isSignalLine, looksLikeBuildTestOutput } from './buildSignals';
export { isSignalLine };
/** Exit code from a bridge shell body (`exit N` on its own line), if present. */
export declare function exitCodeFromToolOutput(text: string): number | undefined;
/** Head of `text` up to `max` chars, cut on a line boundary, with a marker saying what was omitted. */
export declare function clipData(text: string, max: number): string;
/**
 * Passed build/test: keep the command head and summary counts only.
 * Stacks and AssertionError / TypeError lines stay out — exit 0 already said the run passed.
 */
export declare function clipGreenBuildOutput(text: string, max: number): string;
/**
 * Build/test output within `max` chars: every signal line (errors, failed tests, summary) is kept,
 * then as much head/tail context as fits. Marker reports the omitted line count.
 * When `exitCode` is 0, only the summary is kept (stacks from passing tests stay out).
 */
export declare function clipBuildOutput(text: string, max: number, opts?: {
    exitCode?: number;
}): string;
export { looksLikeBuildTestOutput };
/** Tool output clip: build/test keeps signal lines; other shell/data keeps a head clip. */
export declare function clipToolOutput(toolName: string, text: string, max: number, opts?: {
    exitCode?: number;
}): string;
