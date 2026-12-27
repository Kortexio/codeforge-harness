/**
 * Workspace stack detection from marker files only (never from commands the model ran).
 * Pure Node `fs` so the headless bench sees the same result as the IDE.
 */
export interface StackMarker {
    /** Matches a file name (not a path). */
    test: RegExp;
    hint: string;
    stack: string;
}
export declare const STACK_MARKERS: readonly StackMarker[];
export interface WorkspaceStacks {
    stacks: Set<string>;
    /** One line per marker found: `<hint>: <relative path>`. */
    hints: string[];
    /** Directories (relative, `/`-separated, `.` for the root) that hold a marker file. */
    projectDirs: string[];
}
/** True when the workspace has a build/test marker (package.json, csproj, Cargo.toml, …). */
export declare function workspaceHasBuildMarkers(workspaceRoot: string | undefined): Promise<boolean>;
export declare function markerForFile(fileName: string): StackMarker | undefined;
/** Breadth-first scan of the workspace for marker files, up to `maxDepth` levels below the root. */
export declare function detectWorkspaceStacks(workspaceRoot: string | undefined, opts?: {
    maxDepth?: number;
    maxHints?: number;
}): Promise<WorkspaceStacks>;
/** Drop stack-specific tools whose stack has no marker in the workspace. */
export declare function filterToolsForStacks(names: string[], stacks: ReadonlySet<string>): string[];
