/** Unified diff of tracked and untracked files after a harness run. */
export declare function collectGitPatch(workspace: string, opts?: {
    exclude?: string[];
}): {
    patch: string;
    error?: string;
};
