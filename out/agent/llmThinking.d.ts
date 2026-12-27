/**
 * Thinking / chain-of-thought controls for OpenAI-compatible agent rounds.
 *
 * Pattern (Qwen docs, Ollama tools-default-off, OpenCode plan/build):
 * - Agent tool rounds → thinking OFF by default (faster, tool tokens emit correctly)
 * - Agent tool rounds with profile `thinking.toolRounds` → thinking ON (interleaved:
 *   reasoning of the current turn stays in history so each step builds on the last)
 * - Plan mode → thinking ON (deeper exploration)
 * - Only send enable_thinking* when the model supports it: measured by calibrate
 *   (`thinking.supported`), name heuristic only for models not calibrated yet
 */
/** Name heuristic — fallback for models with no measured `thinking.supported`. */
export declare function modelLikelySupportsThinking(model: string | undefined): boolean;
export interface ThinkingRoundInput {
    model: string;
    /** ModelProfile `thinking.supported` (calibrate probe). Wins over the name heuristic. */
    thinkingSupported?: boolean;
    /** Plan mode keeps thinking ON (OpenCode-style). */
    planMode?: boolean;
    /** Native tools present on this request. */
    withTools?: boolean;
    /** Prose JSON tool protocol (still a tool-action turn). */
    proseToolsOnly?: boolean;
    /** ModelProfile `thinking.toolRounds`: reason before choosing each tool call. */
    toolRoundThinking?: boolean;
    /** One-shot escalation after a structural stumble (hybrid thinking). */
    escalatedThinking?: boolean;
    /** Explicit composer pick. Wins over the tool-round on/off switch. */
    reasoningEffort?: 'off' | 'low' | 'medium' | 'high' | 'xhigh';
}
export declare function supportsThinking(input: Pick<ThinkingRoundInput, 'model' | 'thinkingSupported'>): boolean;
/**
 * Whether we should hard-disable thinking for this round.
 * Returns false when the model has no thinking support (do not send flags).
 */
export declare function shouldDisableThinking(input: ThinkingRoundInput): boolean;
/** Whether we should hard-enable thinking (Plan, always-on tool rounds, or escalated). */
export declare function shouldEnableThinking(input: ThinkingRoundInput): boolean;
/**
 * Request body fields for thinking. Empty when the model is not a thinker
 * (avoids 400s on gateways that reject unknown params).
 */
export declare function llmThinkingRequestFields(input: ThinkingRoundInput): Record<string, unknown>;
/** One sampling mode in a ModelProfile (optional knobs omitted when unset). */
export type ProfileSamplingFields = {
    temperature: number;
    top_p: number;
    top_k?: number;
    presence_penalty?: number;
    repeat_penalty?: number;
    min_p?: number;
    dry_multiplier?: number;
};
export type SamplingProfileSlice = {
    plan: ProfileSamplingFields;
    toolThinking: ProfileSamplingFields & {
        presence_penalty: number;
    };
    toolReasoning?: ProfileSamplingFields & {
        presence_penalty: number;
    };
    plain: ProfileSamplingFields;
};
export type LlmSamplingOptions = ProfileSamplingFields;
/** Sampling aligned with Qwen non-thinking vs thinking recommendations (or ModelProfile). */
export declare function llmSamplingOptions(input: ThinkingRoundInput, profile?: SamplingProfileSlice): LlmSamplingOptions;
/**
 * Cap completion tokens for tool rounds (less room for accidental CoT).
 * Mutating tools keep more budget for large write/edit argument payloads.
 */
export declare function toolAwareMaxTokens(completionCap: number, input: ThinkingRoundInput & {
    tools?: Array<{
        function?: {
            name?: string;
        };
    }>;
}, limits?: {
    mutatingMaxTokens: number;
    readOnlyMaxTokens: number;
    thinkingMaxTokens?: number;
}): number;
/** Pull visible CoT out of assistant text for the UI; strip before history. */
export declare function splitThinkContent(raw: string): {
    content: string;
    reasoning: string;
};
export declare function stripThinkBlocks(raw: string): string;
/**
 * Cursor chat: tool-round `content` is a message the user reads, in the same
 * timeline as the tool cards. Think-channel text stays `thought`.
 */
export declare function visibleToolRoundText(input: {
    content: string;
    thought: string;
    hasToolCalls: boolean;
}): {
    content: string;
    thought: string;
};
type MsgLike = {
    role: string;
    content?: unknown;
    tool_calls?: unknown;
    tool_call_id?: unknown;
    name?: unknown;
    reasoning?: unknown;
    reasoning_content?: unknown;
    thinking?: unknown;
};
/**
 * Drop CoT fields and `<think>` blocks so later rounds stay lean.
 * `keepCurrentTurn`: assistant messages after the last user message keep their reasoning as
 * `reasoning_content` (interleaved thinking across the tool steps of one turn). Older turns are
 * always stripped, which matches what Qwen3-style chat templates render.
 */
export declare function stripReasoningFromMessages<T extends MsgLike>(messages: T[], opts?: {
    keepCurrentTurn?: boolean;
}): T[];
/**
 * Soft switch for Qwen3 multi-turn: most recent `/no_think` or `/think` wins.
 * Appended to the last user message (Qwen docs) for the outbound request only.
 */
export declare function applySoftThinkSwitch<T extends MsgLike>(messages: T[], disableThinking: boolean): T[];
/** Chat-completions body that asks for thinking on a tool round (calibrate support probe). */
export declare function thinkingProbeRequest(model: string): Record<string, unknown>;
/**
 * Whether a probe response shows separate reasoning together with a usable answer.
 * Reasoning alone (no tool call, no content) does not count: the round would be wasted.
 */
export declare function thinkingProbeObserved(message: unknown): boolean;
export {};
