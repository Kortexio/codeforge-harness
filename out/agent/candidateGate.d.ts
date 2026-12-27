/**
 * Single statistical gate for calibrate arms and harness revisions.
 * Stratified unpaired bootstrap + no-task regression. Ceiling tasks (both 100)
 * contribute 0 delta and never block.
 */
export declare const DEFAULT_MIN_REPS = 3;
export declare const DEFAULT_TASK_REGRESSION = 2;
export declare const DEFAULT_BOOTSTRAP_SAMPLES = 2000;
export type TaskSideScores = Record<string, {
    baseline: number[];
    candidate: number[];
}>;
export type CandidateDecision = {
    decision: 'keep' | 'revert';
    reason: string;
    baselineMean: number;
    candidateMean: number;
    lowerBound?: number;
};
export declare function meanScore(scores: number[]): number;
/** 90% one-sided lower bound on the mean of resampled values (10th percentile). */
export declare function bootstrapMeanLowerBound(values: number[], samples?: number, quantile?: number, seed?: number): number;
/**
 * Stratified unpaired bootstrap: for each task, resample baseline and candidate
 * with replacement, take mean difference, then average across tasks (ceiling
 * tasks contribute 0). Return the 10th percentile of those aggregated means.
 */
export declare function stratifiedBootstrapLowerBound(byTask: TaskSideScores, samples?: number, seed?: number): number;
export declare function decideCandidate(input: {
    byTask: TaskSideScores;
    minRepsPerTask?: number;
    taskRegressionMargin?: number;
    bootstrapSamples?: number;
}): CandidateDecision;
/** Smallest relative drop in mean cost per run that counts as cheaper. */
export declare const DEFAULT_MIN_COST_GAIN = 0.1;
/**
 * Score gate first (decideCandidate). When scores tie (no task regresses beyond the margin,
 * including ceiling tasks), keep the candidate only if its mean cost per run is at least
 * `minCostGain` lower. Cost is one number per scored run (e.g. tool calls); missing cost reverts.
 */
export declare function decideCostCandidate(input: {
    byTask: TaskSideScores;
    cost: {
        baseline: number[];
        candidate: number[];
    };
    minRepsPerTask?: number;
    taskRegressionMargin?: number;
    minCostGain?: number;
    bootstrapSamples?: number;
}): CandidateDecision & {
    baselineCost?: number;
    candidateCost?: number;
};
/** Ledger: expected labels must match recorded labels with no duplicates. */
export declare function assertLedger(input: {
    expected: string[];
    recorded: string[];
    unscored?: string[];
}): {
    ok: true;
} | {
    ok: false;
    reason: string;
};
