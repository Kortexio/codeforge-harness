/**
 * Per-model harness profile. Defaults match today's hardcoded values.
 * Compensations live here; structural correctness (oracle, leak repair, mutationGuard) does not.
 */
import type { ProfileSamplingFields } from './llmThinking';
/** Re-export for callers that only touch model profiles. */
export type ProfileSamplingSlice = ProfileSamplingFields;
export type ModelProfileRef = {
    serverId: string;
    model: string;
    path: string;
    exists: boolean;
};
/** Profiles already on disk under ~/.CodeForge/ai/model-profiles/. */
export declare function listModelProfileRefs(): ModelProfileRef[];
/**
 * Disk profiles plus models configured on servers (so the editor can create a file on save).
 */
export declare function collectModelProfileChoices(servers: Array<{
    id: string;
    models?: string[];
}>): ModelProfileRef[];
/** Apply Settings → Profile form values onto a base profile (keeps unrelated knobs). */
export declare function applyProfileEditorPatch(base: ModelProfile, patch: {
    thinking?: Partial<ModelProfile['thinking']>;
    sampling?: {
        plan?: Partial<ModelProfile['sampling']['plan']>;
        toolThinking?: Partial<ModelProfile['sampling']['toolThinking']>;
        toolReasoning?: Partial<ModelProfile['sampling']['toolReasoning']>;
        plain?: Partial<ModelProfile['sampling']['plain']>;
    };
    completion?: Partial<ModelProfile['completion']>;
    toolTransport?: ToolTransport | '';
}): ModelProfile;
export type ToolTransport = 'native' | 'text';
/** Wire values. Labels in the composer match Cursor: Low, Medium, High, Extra High. */
export type ReasoningEffort = 'off' | 'low' | 'medium' | 'high' | 'xhigh';
export declare function parseReasoningEffort(raw: unknown): ReasoningEffort | undefined;
export declare function reasoningEffortLabel(effort: ReasoningEffort | undefined): string;
/** Qwen4's tokenizer only accepts off / low / high / xhigh. Everyone else gets Cursor's four. */
export declare function reasoningEffortChoices(model: string): ReasoningEffort[];
export declare function formatContextK(tokens: number): string;
/** Sizes for the Context submenu. `maxTokens` is the live server window when known. */
export declare function contextSizeChoices(maxTokens?: number): Array<{
    tokens: number;
    label: string;
}>;
export type ModelProfile = {
    version: 1;
    serverId: string;
    model: string;
    sampling: {
        plan: ProfileSamplingFields;
        /** Tool rounds with thinking off (the name predates `toolReasoning`). */
        toolThinking: ProfileSamplingFields & {
            presence_penalty: number;
        };
        /** Tool rounds with `thinking.toolRounds` on. Defaults to the tool sampling. */
        toolReasoning: ProfileSamplingFields & {
            presence_penalty: number;
        };
        plain: ProfileSamplingFields;
    };
    completion: {
        mutatingMaxTokens: number;
        readOnlyMaxTokens: number;
    };
    thinking: {
        /**
         * Server returned separate reasoning for an `enable_thinking` tool round (calibrate probe).
         * Unset → name heuristic in `llmThinking.modelLikelySupportsThinking`.
         */
        supported?: boolean;
        /**
         * Reason before each tool call on Agent rounds. Off sends `enable_thinking: false` +
         * `/no_think`, so the model takes the first plausible action. Set by calibrate A/B.
         */
        toolRounds: boolean;
        /**
         * After a structural stumble (guardrail, oracle red, edit miss, loop), the next
         * round thinks once. Independent of toolRounds (always-on).
         */
        escalate: boolean;
        /** Cap escalated thinking rounds per turn. */
        maxEscalationsPerTurn: number;
        /** Completion cap for tool rounds with thinking on (reasoning + tool arguments). */
        maxTokens: number;
        /**
         * Composer pick (Cursor-style). Unset = do not send `reasoning_effort`.
         * Qwen4 accepts off | low | high | xhigh. Other models use low | medium | high | xhigh.
         */
        reasoningEffort?: ReasoningEffort;
    };
    /** Composer context-window pick for this model, in tokens. Unset = server window. */
    contextTokens?: number;
    mutations: {
        /** 0 = no cap. Default 180 on weak write gate. */
        writeMaxContentLines: number;
        largeFileExistingLines: number;
        enforceMassRewriteGate: boolean;
        /** Similar-window edit match when old_string is close but not exact. Default on. */
        similarEditMatch: boolean;
    };
    loop: {
        /**
         * Consecutive steps of identical tool call + result, or of already-read /
         * same-path search refusals, before the stuck-wrap fires. Default 3.
         * Calibrate compares 3 vs 5 and keeps the winner. Raising it lets a weak
         * model re-read a file a couple more times before the turn is forced to stop.
         */
        stallThreshold: number;
        /**
         * Hard ceiling for identical repeats, same-failure streaks, and closed-explore
         * refusals before stuck-wrap. Default 6. Soft stallThreshold still triggers
         * one recovery; tools stay on until this limit.
         */
        consecutiveMistakeLimit: number;
        /**
         * Cap consecutive explore-only tools (escalate at 8, refuse after 12) outside the weak
         * harness too. The weak harness always caps. Set by calibrate when the capped arm ties on
         * score and spends fewer tool calls.
         */
        exploreCap: boolean;
    };
    finish: {
        maxDiagFinishNudges: number;
        specSelfCheckMaxNudges: number;
        specSelfCheckEnabled: boolean;
        /**
         * Plano B: tools that count as an effect for the diagnose-only finish gate.
         * Default is the set the gate used when the list lived in code.
         */
        effectfulTools: string[];
    };
    prompt: {
        renameSearchRule: boolean;
        shellCmdExeHints: boolean;
        forcedWeakSkill: boolean;
    };
    /**
     * User choice for this model: auto (bench decides), weak, or strong.
     * Omitted / unknown → auto. Install default is auto with no classification → weak.
     */
    contractClass?: ContractClassChoice;
    /**
     * How tool calls are transported:
     * - native: server parses tool_calls (default; strong models)
     * - text: tools described in prompt; model emits XML/`tool_calls` in content; CodeForge parses
     */
    toolTransport?: ToolTransport;
    weak: {
        maxWritesWithoutBuild: number;
    };
    orchestrator: {
        autoMinCards: number;
        itemMaxSteps: number;
        itemHardCap: number;
        maxItemAttempts: number;
    };
    calibration?: {
        at: string;
        suite: string;
        passRate: number;
        meanScore: number;
        protocolMeans?: Record<string, number>;
        /** Set by calibrate: weak | strong */
        classification?: 'weak' | 'strong';
        /** Contract fingerprint when this calibration was measured. */
        contract?: string;
        /** True when the live contract no longer matches `contract`. */
        stale?: boolean;
    };
    history?: Array<{
        at: string;
        rule: string;
        from: unknown;
        to: unknown;
    }>;
};
export declare function defaultModelProfile(serverId?: string, model?: string): ModelProfile;
export declare function mergeModelProfile(base: ModelProfile, over: Partial<ModelProfile> | undefined): ModelProfile;
export declare function profileFilePath(serverId: string, model: string): string;
/**
 * The server returned reasoning while `thinking.supported` was still unmeasured.
 * Persist it so later rounds honor the profile's thinking cap.
 * Returns true when the profile changed.
 */
export declare function markThinkingSupported(profile: ModelProfile, filePath?: string): boolean;
export declare function saveModelProfile(profile: ModelProfile, filePath?: string): void;
export type LoadModelProfileOpts = {
    /** Skip creating the file on first load (tests). */
    createIfMissing?: boolean;
    /** Apply online hysteresis from rollup (default true for real runs). */
    applyHysteresis?: boolean;
    filePath?: string;
};
/**
 * Load profile from disk merged over defaults. Creates the file with defaults on first load.
 */
export declare function loadModelProfile(serverId: string, model: string, opts?: LoadModelProfileOpts): ModelProfile;
/**
 * Resolve profile for a run: disk profile, then optional server sampling override
 * (same precedence as opts.sampling over llmSamplingOptions).
 */
export declare function resolveProfileForRun(serverId: string, model: string, serverSampling?: Partial<ProfileSamplingFields>, opts?: LoadModelProfileOpts): ModelProfile;
export type CalibrationStats = {
    passRate: number;
    badArgsRate: number;
    lengthExits: number;
    totalRuns: number;
    /** Native tool_calls observed (0 → never trust "strong" for local XML models). */
    nativeToolCalls?: number;
};
export type CalibrationClass = 'weak' | 'strong';
/** User override for the I/O contract class of one model. */
export type ContractClassChoice = 'auto' | 'weak' | 'strong';
/** Effective contract class for a run (texts, tool surface, gates). */
export type ContractClass = 'weak' | 'strong';
/**
 * Normalize a stored / UI value. Unknown → auto.
 * Legacy weakModelMode: on/force → weak; off/auto → auto.
 */
export declare function resolveContractClassChoice(raw: unknown): ContractClassChoice;
/**
 * Effective I/O class for this profile.
 * User weak/strong wins over bench and hysteresis. Auto uses calibration when fresh.
 */
export declare function resolveContractClass(profile: ModelProfile): ContractClass;
/**
 * Classify from protocol + pass rate — not from model name.
 * Clean tool protocol → strong (drop cost knobs); otherwise keep weak defaults.
 * Strong requires a minimum pass rate and at least one native tool call when measured.
 */
export declare function classifyCalibration(stats: CalibrationStats): CalibrationClass;
/** Reset to hand-tuned weak defaults (ignore online flips from the calibrate window). */
export declare function applyWeakCalibration(profile: ModelProfile): ModelProfile;
/** Strong-model knobs when protocol looks clean. */
export declare function applyStrongCalibration(profile: ModelProfile, stats: CalibrationStats): ModelProfile;
export type CalibrationArm = {
    passes: number;
    runs: number;
    meanScore: number;
};
/**
 * @deprecated Prefer decideCandidate from candidateGate (stratified bootstrap).
 * Kept as a thin wrapper for callers that only have aggregate pass/mean stats.
 */
export declare function candidateArmWins(baseline: CalibrationArm, candidate: CalibrationArm): boolean;
/** Fewest reps per task before calibrate may measure another tool transport. */
export declare const MIN_REPS_FOR_TRANSPORT_CHANGE = 3;
/**
 * Transport worth measuring against the current one, or undefined when protocol stats give no
 * reason to try. Calibrate runs the candidate and keeps it only if `candidateArmWins`.
 * One rep per task is noise (a single leaky cell can dominate the rate), so it never proposes.
 */
export declare function candidateToolTransport(input: {
    reps: number;
    current: ToolTransport;
    classification: CalibrationClass;
    badArgsRate: number;
    refusalRate: number;
}): ToolTransport | undefined;
/** Classify then apply weak or strong knobs. */
export declare function applyCalibrationFromStats(profile: ModelProfile, stats: CalibrationStats): {
    profile: ModelProfile;
    classification: CalibrationClass;
};
