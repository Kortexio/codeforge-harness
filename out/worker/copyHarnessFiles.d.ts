/**
 * checks.lock and oracle.json live under .CodeForge/, which git ignores.
 * A worktree or a fresh clone does not receive them unless they are copied.
 */
export declare function copyHarnessFiles(sourceRoot: string, targetRoot: string): string[];
