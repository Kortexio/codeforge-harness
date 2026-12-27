/**
 * Spill clipped tool output to `.CodeForge/tool-output/` so the model can
 * read the full path later instead of re-running the command.
 */
export declare const TOOL_OUTPUT_DIR_REL = ".CodeForge/tool-output";
/**
 * A tail at or below this stays in the tool result. Spilling a few hundred
 * characters is what sends a weak model back to re-read the same file.
 */
export declare const CLIP_SLACK_CHARS = 1500;
export declare function toolOutputDir(workspaceRoot: string): string;
export declare function spillToolOutput(workspaceRoot: string | undefined, fullText: string, opts?: {
    toolName?: string;
}): Promise<string | undefined>;
/** Delete spill files older than 7 days (best-effort). */
export declare function cleanupToolOutputSpill(workspaceRoot: string | undefined): Promise<number>;
/**
 * Clip text and, when clipped, append a spill path marker.
 * Returns the clipped text (possibly with spill marker).
 */
export declare function clipWithSpill(workspaceRoot: string | undefined, toolName: string, text: string, max: number, clipFn: (name: string, t: string, m: number) => string): Promise<string>;
