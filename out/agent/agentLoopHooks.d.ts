/**
 * Plano B seams for the CodeForge loop. `prepareAgentRound` runs before each model
 * request (steering already queued, then the same history sanitize as before).
 * `finishAgentTurn` is the finish gate's continue/end answer. Abort stays outside.
 */
/** One retry for 502 / aborted stream when the person did not cancel. Overflow is separate. */
export declare function shouldRetryTransientLlm(input: {
    status: number;
    errText: string;
    userCancelled: boolean;
    userAborted: boolean;
    alreadyRetried: boolean;
    isOverflow: boolean;
}): boolean;
export declare function prepareAgentRound<T>(input: {
    messages: T[];
    keepReasoning: boolean;
    drainSteering?: () => string[];
    sanitize: (messages: T[], keepReasoning: boolean) => T[];
}): {
    messages: T[];
    outbound: T[];
};
/** `continue` means the finish gate refused; `end` means the prose reply may close the turn. */
export declare function finishAgentTurn(input: {
    refuseDiag: boolean;
}): 'continue' | 'end';
/** Tools that may run together. One mutating or approval-gated call makes the whole batch sequential. */
export declare const PARALLEL_READ_TOOLS: Set<string>;
export declare function batchRunsInParallel(names: string[], needsApproval: (name: string) => boolean): boolean;
/** Final actions. A batch of only these skips the next model round. */
export declare const TERMINAL_TOOLS: Set<string>;
export declare function batchTerminates(names: string[]): boolean;
