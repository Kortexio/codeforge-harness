/**
 * Test-time harness revision (Harness Learning).
 * A proposer persona edits a bounded artifact. The artifact is kept only when
 * repeated benchmark scores beat the parent by a margin. Oracle, tests, and
 * guard code are not editable.
 */
import { DEFAULT_BOOTSTRAP_SAMPLES, DEFAULT_MIN_REPS, DEFAULT_TASK_REGRESSION, meanScore, bootstrapMeanLowerBound } from './candidateGate';
import { type ModelProfile } from './modelProfile';
import { type ProtocolRollup } from './protocolTelemetry';
export { DEFAULT_MIN_REPS, DEFAULT_TASK_REGRESSION, DEFAULT_BOOTSTRAP_SAMPLES, meanScore, bootstrapMeanLowerBound };
export declare const HARNESS_SECTIONS: readonly ["workflow", "writePolicy", "toolContract"];
export type HarnessSection = (typeof HARNESS_SECTIONS)[number];
export declare const SECTION_MAX_CHARS = 1200;
export declare const DEFAULT_MIN_DELTA = 2;
/** Artifact text must not smuggle phrase matchers or a license to skip checks. */
export declare const FORBIDDEN_SNIPPETS: string[];
export type HarnessKnobs = {
    writeMaxContentLines?: number;
    mutatingMaxTokens?: number;
    enforceMassRewriteGate?: boolean;
};
export type HarnessHistoryEntry = {
    at: string;
    decision: 'keep' | 'revert';
    reason: string;
    diagnosis: string;
    parentMean?: number;
    candidateMean?: number;
    parentReps: number;
    candidateReps: number;
};
export type HarnessScreen = {
    tokenCount: number;
    at: string;
};
export type HarnessArtifact = {
    version: 1;
    revision: number;
    sections: Record<HarnessSection, string>;
    knobs: HarnessKnobs;
    history: HarnessHistoryEntry[];
    /**
     * Set when a revision was kept after fixture-token screening.
     * Absent on legacy artifacts → treated as empty at load (quarantine).
     */
    screen?: HarnessScreen;
    /** Contract fingerprint the revision was measured against (F2). */
    contract?: string;
};
export type SectionEvidence = {
    run: string;
    step: number;
};
export type HarnessEdit = {
    diagnosis: string;
    sections: Partial<Record<HarnessSection, string>>;
    knobs: HarnessKnobs;
    /** Per non-empty section: trajectory moments that justify the text. */
    evidence?: Partial<Record<HarnessSection, SectionEvidence[]>>;
};
export type ParseProposerOpts = {
    forbiddenTokens?: string[];
    /** Known run labels → max tool step index (1-based) in that run's log. */
    knownRuns?: Record<string, number>;
    /** Require evidence citations for non-empty sections (default true when knownRuns set). */
    requireEvidence?: boolean;
};
export declare function emptyHarnessArtifact(): HarnessArtifact;
export declare function harnessFilePath(serverId: string, model: string, dir?: string): string;
export declare function loadHarnessArtifact(serverId: string, model: string, filePath?: string): HarnessArtifact;
export declare function saveHarnessArtifact(artifact: HarnessArtifact, filePath: string): void;
/** Stamp a kept artifact after fixture-token screening. */
export declare function stampScreen(artifact: HarnessArtifact, tokenCount: number, at?: string): HarnessArtifact;
/** First fixture token found in any section body, if any. */
export declare function artifactFixtureHit(artifact: HarnessArtifact, tokens: string[]): string | undefined;
export declare function artifactHasContent(artifact: HarnessArtifact): boolean;
/**
 * System block injected for this model. Empty when nothing has been kept or screened,
 * or when the artifact's contract no longer matches the live harness contract.
 */
export declare function learnedHarnessBlock(artifact: HarnessArtifact, liveContract?: string): string;
export declare function applyHarnessKnobs(profile: ModelProfile, artifact: HarnessArtifact): ModelProfile;
export declare function formatExecutionReport(rollup: ProtocolRollup | undefined): string;
export type TaskOutcome = {
    task: string;
    /** Kept for the decision gate only — never shown to the proposer. */
    score: number;
    loopExit?: string;
    steps?: number;
    /** Kept for the decision gate only — never shown to the proposer. */
    hiddenFailed: string[];
    checksFailed: string[];
    replyTail?: string;
    /** Full tool trajectory for this run (proposer evidence). */
    toolLog?: string;
    /** Visible (non-hidden) test output only. */
    visibleOutput?: string;
    /** Stable run label for evidence citations, e.g. T2-r1. */
    runId?: string;
};
/**
 * Proposer-facing report: trajectories, visible output, loop exits.
 * Scores and hidden-test names stay out (Harness² answer-free boundary).
 */
export declare function formatTaskOutcomes(outcomes: TaskOutcome[]): string;
/**
 * Refuse a proposer report that still contains grader verdicts (hidden names or scores).
 * Tripwire on the boundary — primary defence is formatTaskOutcomes.
 */
export declare function assertNoGraderVerdicts(report: string, hiddenNames: string[]): string | undefined;
export type ProposeDimension = 'all' | 'INV' | 'DOM';
export declare function proposerMessages(artifact: HarnessArtifact, report: string, dimension?: ProposeDimension): Array<{
    role: 'system' | 'user';
    content: string;
}>;
export declare function composeMessages(input: {
    parent: HarnessArtifact;
    inv: HarnessArtifact;
    dom: HarnessArtifact;
    parentReport: string;
    invProbe: string;
    domProbe: string;
}): Array<{
    role: 'system' | 'user';
    content: string;
}>;
export declare function parseComposeChoice(raw: string): {
    ok: true;
    choice: 'merge' | 'inv' | 'dom' | 'KEEP_BASE';
    edit: HarnessEdit;
} | {
    ok: false;
    error: string;
};
/** Restrict an edit to the sections allowed for a propose dimension. */
export declare function filterEditToDimension(edit: HarnessEdit, dimension: ProposeDimension): HarnessEdit;
/** Pull the proposer object out of prose, fences, or a leading think block. */
export declare function extractProposerJson(raw: string): unknown;
export declare function parseProposerEdit(raw: string, opts?: ParseProposerOpts): {
    ok: true;
    edit: HarnessEdit;
} | {
    ok: false;
    error: string;
};
export declare function applyHarnessEdit(parent: HarnessArtifact, edit: HarnessEdit): HarnessArtifact;
export type TaskPairedScores = Record<string, {
    parent: number[];
    candidate: number[];
}>;
/**
 * Keep a revision only when the shared candidate gate clears: enough reps,
 * no task regression beyond the margin, and stratified bootstrap lower bound > 0.
 * Ceiling tasks (both sides at 100) never block.
 */
export declare function decideRevision(input: {
    byTask: TaskPairedScores;
    minRepsPerTask?: number;
    taskRegressionMargin?: number;
    bootstrapSamples?: number;
}): {
    decision: 'keep' | 'revert';
    reason: string;
    parentMean: number;
    candidateMean: number;
};
/** True when held-out CS tasks drop versus the parent under the same margin. */
export declare function holdoutRegressed(parent: TaskPairedScores, candidate: TaskPairedScores, margin?: number): string | undefined;
export type HarnessRevisionOutcome = {
    kept: boolean;
    reason: string;
    diagnosis: string;
    artifact: HarnessArtifact;
    parentMean?: number;
    candidateMean?: number;
    scored: boolean;
    /** Proposer report still carried grader verdicts; nothing was proposed. */
    leak?: boolean;
};
/**
 * The parent is scored first so the proposer sees its per-task results; a
 * proposal written from protocol counters alone cannot target task failures.
 */
export type HarnessScorePhase = {
    phase: 'parent';
    artifact: HarnessArtifact;
} | {
    phase: 'paired';
    parent: HarnessArtifact;
    candidate: HarnessArtifact;
};
export type HarnessScoreResult = {
    byTask: TaskPairedScores;
};
export declare function executeHarnessRevision(opts: {
    artifact: HarnessArtifact;
    report: string;
    propose: (messages: Array<{
        role: 'system' | 'user';
        content: string;
    }>) => Promise<string>;
    score: (input: HarnessScorePhase) => Promise<HarnessScoreResult>;
    /** Per-task results gathered while scoring the parent. */
    parentOutcomes?: () => TaskOutcome[];
    /** Fixture identifiers that must not appear in section text. */
    forbiddenTokens?: string[];
    /** Hidden-test names that must not appear in the proposer report. */
    hiddenNames?: string[];
    minRepsPerTask?: number;
    taskRegressionMargin?: number;
    now?: string;
    /** Optional contract fingerprint stamped on a kept revision (F2). */
    contract?: string;
    /**
     * Propose–Probe–Compose: propose INV + DOM, one probe each, compose, then gate.
     * When set, `scoreProbe` must return a short trajectory summary for the composer.
     */
    ppc?: boolean;
    scoreProbe?: (input: {
        label: 'inv' | 'dom';
        artifact: HarnessArtifact;
    }) => Promise<{
        summary: string;
    }>;
}): Promise<HarnessRevisionOutcome>;
/**
 * Artifact as written for a scored run. The agent quarantines unscreened artifacts
 * that have content, so an unstamped candidate would be scored as the empty harness.
 * Content with a fixture token is refused instead of stamped.
 */
export declare function screenForScoring(artifact: HarnessArtifact, forbiddenTokens: string[]): {
    ok: true;
    artifact: HarnessArtifact;
} | {
    ok: false;
    reason: string;
};
export type HarnessRevisionOpts = Parameters<typeof executeHarnessRevision>[0];
export type SequentialStepRecord = HarnessRevisionOutcome & {
    step: number;
    parentRevision: number;
};
/**
 * Sequential recursion: run `steps` revisions, each starting from the artifact the
 * previous step returned (the kept candidate, or the same parent with the revert in
 * its history so the next proposer sees why). A grader-verdict leak ends the loop.
 * `afterStep` may veto a keep (holdout) and must return the outcome to carry forward.
 */
export declare function executeSequentialRevision(opts: Omit<HarnessRevisionOpts, 'artifact'> & {
    artifact: HarnessArtifact;
    steps: number;
    beforeStep?: (step: number, parent: HarnessArtifact) => void | Promise<void>;
    afterStep?: (step: number, outcome: HarnessRevisionOutcome, parent: HarnessArtifact) => HarnessRevisionOutcome | Promise<HarnessRevisionOutcome>;
}): Promise<{
    final: HarnessArtifact;
    steps: SequentialStepRecord[];
}>;
export type TransferPrecheck = {
    ok: true;
} | {
    ok: false;
    status: 'NotRun';
    reason: string;
};
/** A learned artifact may be scored on another task set only if it has content and no target fixture tokens. */
export declare function transferPrecheck(artifact: HarnessArtifact, targetTokens: string[]): TransferPrecheck;
/** Paired empty-vs-learned scores on the target set, decided by the same candidate gate. */
export declare function decideTransfer(byTask: Record<string, {
    empty: number[];
    learned: number[];
}>): {
    decision: 'keep' | 'revert';
    reason: string;
    emptyMean: number;
    learnedMean: number;
};
