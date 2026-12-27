/**
 * Structural mutation gates. Path and file-diff only — not user-text intent.
 *
 * - During the spec edge-case check, no test-dir changes and no new workspace files.
 * - A test file that was on disk when the turn started is the spec: not deleted or renamed.
 * - An edit/write of a test file that already existed must keep every assertion line
 *   (adding tests is fine; so is following a rename the turn made in the source).
 */
/** True when `rel` is on disk under `root` and was last modified before `turnStartMs`. */
export declare function existedBeforeTurn(root: string | undefined, rel: string, turnStartMs: number): boolean;
export declare function existingTestMutationRefusal(input: {
    /** codeforge.ai.protectExistingTests (default true). */
    enabled: boolean;
    tool: string;
    path: string;
    isTestPath: boolean;
    /** The file was on disk before this turn started (not created by this turn). */
    existedAtTurnStart: boolean;
}): string | undefined;
export declare function specCheckMutationRefusal(input: {
    /** True after the one-shot spec edge-case note was sent. */
    active: boolean;
    tool: string;
    isTestPath: boolean;
    /** False when write/apply_patch would create a path that is not on disk. */
    fileExists: boolean;
    /** The target is inside the harness scratch directory: probes belong there. */
    inScratch?: boolean;
}): string | undefined;
/** Preview of an edit. Undefined when old_string is not in the file (the edit tool reports that). */
export declare function applyEditPreview(before: string, oldString: string, newString: string, replaceAll: boolean): string | undefined;
export type ChangedFile = {
    path: string;
    before: string;
    after: string;
};
/**
 * Identifiers that were in a changed non-test file before this turn and are gone from it now
 * (renamed or removed). Plain tokens, so it works for any language.
 */
export declare function removedIdentifiers(changed: ChangedFile[], isTestPath: (p: string) => boolean): string[];
/**
 * Assertion lines present in `before` that are missing or altered in `after`.
 * A line rewritten only by replacing names in `renamed` (removed from the source this turn)
 * with other identifiers counts as kept.
 */
export declare function missingAssertions(before: string, after: string, renamed?: readonly string[]): string[];
/**
 * Test files on disk under `root`, relative, `/` separators. Skips dependency and build dirs.
 * Used as a snapshot before shell: any path that is gone afterwards was removed by the command.
 */
export declare function listExistingTestPaths(root: string | undefined, maxDepth?: number): string[];
/** Paths from a pre-shell snapshot that are no longer files. */
export declare function missingTestPaths(root: string | undefined, before: readonly string[]): string[];
export declare function shellRemovedTestsRefusal(paths: readonly string[]): string;
export declare function assertionEditRefusal(path: string, missing: string[]): string | undefined;
