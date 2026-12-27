/**
 * Structural finish gate: exploration-only runs cannot close as "done"
 * (weak models otherwise stop at a bug list). Not intent sniffing on user text.
 */
/** Tools that change the workspace, run mutating commands, or act on the browser UI. */
export declare const EFFECTFUL_TOOLS: Set<string>;
export declare function isReadOnlyShellCommand(command: string): boolean;
/** Profile list when set, otherwise the built-in set. An empty declared list is ignored. */
export declare function resolveEffectfulTools(declared?: readonly string[]): Set<string>;
export declare function isEffectfulTool(name: string, command?: string, declared?: ReadonlySet<string>, args?: Record<string, unknown>): boolean;
export type DiagFinishGateInput = {
    planMode?: boolean;
    askMode?: boolean;
    /** Find-in-repo mode: same finish policy as ask (no effectful demand). */
    exploreOnly?: boolean;
    coachMode?: boolean;
    statusQuestion?: boolean;
    /** Model claimed blocked: <reason>. */
    blocked?: boolean;
    /** Successful effectful tools this runAgentWithTools invocation. */
    effectfulCount: number;
    /** Any tool executed this run (including explore-only). */
    anyToolCount: number;
    /** How many times we already refused diagnose-only finish this run. */
    diagFinishNudges: number;
    /** Max refuses before accepting prose finish. */
    maxDiagFinishNudges?: number;
    /**
     * Implementation sub-run (orchestrator item): a reply with no tool at all is not a finish
     * either — there is no question to answer, only work to do.
     */
    requireEffect?: boolean;
    /**
     * A person reads the reply and can send the next turn (IDE chat). Headless runs
     * (bench, CI) have nobody to say "go on", so only they keep the diagnose-only refusal.
     */
    humanInLoop?: boolean;
};
/**
 * True when the harness should refuse prose finish and demand an effectful tool
 * (or blocked:) instead of accepting a diagnosis-only wrap-up.
 */
export declare function shouldRefuseDiagFinish(input: DiagFinishGateInput): boolean;
export type PlanFinishGateInput = {
    planMode?: boolean;
    askMode?: boolean;
    exploreOnly?: boolean;
    coachMode?: boolean;
    statusQuestion?: boolean;
    blocked?: boolean;
    /** ask_user was answered in this turn: the person already steered it. */
    askedUser?: boolean;
    /** Open items left in the current saved plan. */
    pendingItems: number;
    /** An item status changed or a plan path was written in this turn. */
    planWorkThisTurn: boolean;
    /** How many times this refusal already fired in this turn. */
    planFinishNudges: number;
};
/**
 * Refuse finish while the turn worked on a saved plan and items remain open.
 * One reminder per step (caller increments planFinishNudges); no single-refusal cap.
 * The plan is the authorization for all its items, so the next one starts without asking.
 */
export declare function shouldRefusePlanFinish(input: PlanFinishGateInput): boolean;
export type TodoFinishGateInput = {
    planMode?: boolean;
    askMode?: boolean;
    exploreOnly?: boolean;
    coachMode?: boolean;
    statusQuestion?: boolean;
    blocked?: boolean;
    askedUser?: boolean;
    /** Pending or in-progress checklist rows. */
    pendingTodos: number;
    /** A file was written or todo_write ran in this turn. */
    todoWorkThisTurn: boolean;
    /** Shared with the plan gate so the two never stack. */
    nudges: number;
};
/**
 * Refuse finish while the checklist still has open rows after work.
 * Shared nudge counter with the plan gate so the two never stack in one step.
 * Does not look at humanInLoop: the IDE must not finish a turn that left items open.
 */
export declare function shouldRefuseTodoFinish(input: TodoFinishGateInput): boolean;
export type CompletionFinishGateInput = {
    /** Top-level Agent build only (depth === 0 and not Ask/Explore/Plan/Coach/status). */
    requireCompletionTool: boolean;
    /** Model claimed blocked: <reason>. */
    blocked?: boolean;
    /** ask_user was answered in this turn. */
    askedUser?: boolean;
    /** Successful effectful writes/edits this turn. */
    effectfulWriteCount: number;
    /** Open plan items (pending). */
    pendingPlanItems: number;
    /** Open checklist rows (pending or in_progress). */
    pendingTodos: number;
    /** Files changed and oracle is not yet green (and not an intentional none). */
    verificationOutstanding: boolean;
    /** submit_and_exit ran successfully in this batch. */
    submitted?: boolean;
};
/**
 * True when a top-level Agent turn still has open obligation and must not
 * finish on prose (or a batch without submit_and_exit).
 * Independent of shouldRefuseDiagFinish / humanInLoop.
 */
export declare function hasOpenCompletionObligation(input: CompletionFinishGateInput): boolean;
/** Refuse prose finish when an open obligation remains. */
export declare function shouldRefuseCompletionFinish(input: CompletionFinishGateInput): boolean;
export type SubmitExitDecision = {
    action: 'done';
    summary: string;
} | {
    action: 'continue';
    detail: string;
} | {
    action: 'blocked';
    reason: string;
};
/**
 * Decide whether submit_and_exit closes the turn.
 * verified:true needs oracle green, intentional none, or no writes to verify.
 * Local browser After-state console/pageerror (Copilot/Cursor verify criteria) also blocks.
 */
export declare function decideSubmitAndExit(input: {
    summary: string;
    verified: boolean;
    changedFiles: boolean;
    oracleGreen: boolean;
    oracleNone: boolean;
    hasVerifyCommands: boolean;
    /** When false (Oracle-after-writes off), verified submit may finish without commands. */
    requireVerification?: boolean;
    /** Last local in-IDE After-state errors (pageerror, console error, requestfailed). */
    blockingRuntimeIssues?: string[];
    /** Bench / runAgent: refuse verified submit with no writes. Chat with a person keeps the old gate. */
    refuseEmptyWrites?: boolean;
}): SubmitExitDecision;
export type SpecSelfCheckInput = {
    planMode?: boolean;
    askMode?: boolean;
    exploreOnly?: boolean;
    coachMode?: boolean;
    statusQuestion?: boolean;
    blocked?: boolean;
    /** Build/test verified green this run (oracle or test command). */
    verifiedGreen: boolean;
    /** Production source files written/edited. */
    writtenSourceCount: number;
    /** Spec/docs paths read this run. */
    readSpecCount: number;
    /** Test files written/edited. */
    writtenTestCount: number;
    /** How many times this one-shot already fired. */
    specCheckNudges: number;
    /** From ModelProfile.finish (default true). */
    specSelfCheckEnabled?: boolean;
    /** From ModelProfile.finish (default 1). */
    specSelfCheckMaxNudges?: number;
    /** IDE chat: the person reads the reply; no coaching turn before finish. */
    humanInLoop?: boolean;
};
/**
 * One-shot structural reminder after production edits when a spec was read
 * or no tests were touched. Path/oracle state only — not reply-text sniffing.
 */
export declare function shouldRequestSpecSelfCheck(input: SpecSelfCheckInput): boolean;
/** Browser observe / act tools that prove the UI was exercised. */
export declare const RUNTIME_OBSERVE_TOOLS: Set<string>;
export declare function isRuntimeObserveTool(name: string): boolean;
/**
 * True when a shell/dotnet command is the recorded verification (does not count
 * as runtime launch/observe).
 */
export declare function isOracleBuildOrTestCommand(command: string, oracleCommands?: string[]): boolean;
/**
 * Whether a successful tool call counts toward runtime verification.
 * Browser observe tools always count; shell/dotnet only when not build/test.
 */
export declare function countsAsRuntimeObserve(name: string, command?: string, oracleCommands?: string[], browserToolsOn?: boolean): boolean;
export type RuntimeVerifyInput = {
    planMode?: boolean;
    askMode?: boolean;
    exploreOnly?: boolean;
    coachMode?: boolean;
    statusQuestion?: boolean;
    blocked?: boolean;
    /**
     * True when build/test is green, or there is no oracle for this workspace
     * (same idea as requiring green before other finish extras).
     */
    verifiedGreen: boolean;
    writtenSourceCount: number;
    /** Successful runtime observe tools (browser or non-oracle shell) this run. */
    runtimeObserveCount: number;
    runtimeVerifyNudges: number;
    /** Default 1 (one-shot). */
    runtimeVerifyMaxNudges?: number;
    /** Default true. */
    runtimeVerifyEnabled?: boolean;
    /** IDE chat: the person reads the reply; no coaching turn before finish. */
    humanInLoop?: boolean;
    /** In-IDE browser is on the tool surface. Shell start does not count as observe. */
    browserToolsOn?: boolean;
};
/**
 * One-shot: after source edits, refuse prose finish until the model launches/observes
 * the running app (browser or non-oracle shell). Path/tool counts only.
 */
export declare function shouldRequestRuntimeVerify(input: RuntimeVerifyInput): boolean;
