/**
 * Per-run scratch directory for one-off probes (outside the workspace, removed when the run ends).
 *
 * The agent runs a probe to check boundary values. Without a known place for it, every probe cost a
 * mkdir, a cleanup call, an approval dialog for each write outside the workspace, and path-quoting
 * retries. The harness owns this directory: writes inside it need no approval and the harness
 * deletes it when the run ends, so the model has no cleanup call to make.
 */
export declare function scratchRoot(): string;
/** Create and register a fresh scratch directory for one run. */
export declare function createScratchDir(): string;
/** True when `absPath` is the scratch directory of a live run, or inside it. */
export declare function isInsideScratch(absPath: string): boolean;
/** Unregister and delete a scratch directory. Deletes only directories this module created. */
export declare function removeScratchDir(dir: string | undefined): void;
export declare function liveScratchDirsForTests(): string[];
