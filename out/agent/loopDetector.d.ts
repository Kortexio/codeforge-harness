/**
 * Detects tool-loop stalls from identical call+result streaks (and related counters).
 * Pure — no vscode.
 *
 * No explore-step soft/hard caps: like Cursor/Claude Code, reads are unlimited within the
 * turn step budget. Stall = identical repeats, the same failure line in a row, or browser UI unchanged.
 */
export declare const EXPLORE_TOOL_NAMES: readonly ["read", "list", "search", "retrieve", "symbols", "definition", "references"];
export declare function isExploreToolName(name: string): boolean;
/**
 * Tools that count as real progress for write/oracle gates elsewhere.
 * skill / update_status / await_shell alone must NOT reset progress streaks.
 */
export declare const EFFECTFUL_TOOL_NAMES: readonly ["edit", "write", "apply_patch", "delete", "rename", "shell", "dotnet", "browser_navigate", "browser_click", "browser_type", "browser_key", "browser_mouse", "browser_snapshot", "browser_screenshot"];
export declare function isEffectfulToolName(name: string): boolean;
/** First error line of a failed tool result with paths, times and standalone numbers masked. */
export declare function failureSignature(output: string): {
    key: string;
    line: string;
} | undefined;
export interface LoopDetector {
    recordCall(fingerprint: string, resultHash: string): {
        note?: string;
    };
    /** A failed tool call. The same masked error line in a row is a stall, whatever the command. */
    recordFailure(output: string): void;
    /** A successful edit, write or apply_patch ends the failure streak. */
    recordSuccessfulWrite(): void;
    endStep(): void;
    shouldStop(): boolean;
    cause(): string;
    setUnchangedStreak(n: number): void;
    getUnchangedStreak(): number;
    /** Consecutive steps where every call repeated a prior fingerprint+result. */
    getConsecutiveIdenticalSteps(): number;
    /** Which stall is active, if shouldStop() is true. */
    stallKind(): 'identical' | 'failure' | 'unchanged' | null;
    /** Clear the identical-call streak so one recovery round can run. */
    resetIdenticalStreak(): void;
}
/** Simple stable hash of tool result text (for identity, not security). */
export declare function hashResult(text: string): string;
/** Soft identical / closed-explore streak before one recovery. Floor 2. */
export declare function resolveStallThreshold(n?: number): number;
/** Hard ceiling before stuck-wrap. At least the soft stall threshold. */
export declare function resolveConsecutiveMistakeLimit(n?: number, stallThreshold?: number): number;
export declare function createLoopDetector(opts?: {
    stallThreshold?: number;
    consecutiveMistakeLimit?: number;
}): LoopDetector;
/** Soft identical streak reached (recovery), before the hard mistake limit. */
export declare function shouldRecoverIdenticalStall(input: {
    identicalSteps: number;
    stallThreshold: number;
    mistakeLimit: number;
}): boolean;
/**
 * A model round that made no progress: no tools, only think, already-refused
 * explore, or browser actions whose page did not change.
 */
export declare function isNoEffectRound(input: {
    toolNames: string[];
    closedExploreOnly: boolean;
    hadUiChange: boolean;
    hadUiUnchanged: boolean;
    /** Batch action labels (e.g. `think`, `read advised (already-in-context)`). */
    actionLabels?: string[];
}): boolean;
/** Two no-effect rounds in a row: end the turn (Ask/Explore/Plan, or after recovery failed). */
export declare function shouldStopNoEffect(noEffectRounds: number): boolean;
/**
 * Agent implement: first no-effect streak keeps tools on (explore dropped) instead of wrapping.
 */
export declare function shouldRecoverNoEffect(input: {
    noEffectRounds: number;
    recovered: boolean;
}): boolean;
/** After that recovery, one more no-effect round wraps stuck. */
export declare function shouldStopNoEffectAfterRecovery(input: {
    noEffectRounds: number;
    recovered: boolean;
}): boolean;
/** Copy of the active set with read/list/search/… removed so the next round can only mutate. */
export declare function dropExploreTools(names: Iterable<string>): Set<string>;
