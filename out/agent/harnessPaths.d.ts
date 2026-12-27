/**
 * Workspace paths the harness writes for itself. Search and the code index
 * must not treat them as project source. Skills, rules and hooks stay visible.
 */
export declare function normalizeFsPath(filePath: string): string;
/** True for harness artifacts that must not show up in code search. */
export declare function isHarnessPrivatePath(filePath: string): boolean;
/** True for anything under a workspace `.CodeForge` directory. */
export declare function isUnderCodeForgeDir(filePath: string): boolean;
/** Index watcher skips harness files. Source outside `.CodeForge/` still refreshes. */
export declare function shouldIndexFileEvent(fsPath: string): boolean;
/**
 * Glob passed to the editor search. Brace groups cover the usual build
 * dirs; `.CodeForge` private trees are also dropped in the result filter
 * because a single glob cannot express every nested folder reliably.
 */
export declare const WORKSPACE_SEARCH_EXCLUDE = "**/{node_modules,.git,bin,obj,dist,out,.vs}/**";
