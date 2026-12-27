/**
 * Read-before-edit gate: pure decision + remedy formatting.
 * State is explicit (no module globals).
 */
export type ReadGateState = {
    /** Paths read (or remedied) this turn — satisfies mutate gates. */
    readThisTurn: Set<string>;
    /** Paths seen earlier in the session (preload / prior reads). */
    readPathsSeen: Set<string>;
};
export declare function createReadGateState(): ReadGateState;
export declare function markReadThisTurn(state: ReadGateState, pathKey: string): void;
export declare function pathSeenBefore(state: ReadGateState, pathKey: string): boolean;
export type ReadGateDecision = {
    allow: true;
} | {
    allow: false;
    /** Mark this path as read this turn after attaching the remedy. */
    markPath: string;
    /** Numbered excerpt to append (empty when file missing). */
    excerpt: string;
    message: string;
};
export type ReadGateFileText = string | undefined;
/**
 * Decide whether edit/apply_patch may proceed (must have read this turn).
 */
export declare function decideEditReadGate(state: ReadGateState, pathArg: string, fileText: ReadGateFileText, oldString?: string): ReadGateDecision;
/**
 * Decide whether write may overwrite a previously-seen file without a read this turn.
 */
export declare function decideWriteReadGate(state: ReadGateState, pathArg: string, fileText: ReadGateFileText): ReadGateDecision;
/** Apply a refuse decision: mark the path as read this turn. */
export declare function applyReadGateRemedy(state: ReadGateState, decision: ReadGateDecision): void;
