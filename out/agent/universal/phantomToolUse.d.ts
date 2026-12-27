/**
 * Detects a "phantom" tool announcement: the assistant's text says it is about to call a tool
 * (in English or Portuguese, since this harness serves both) but no tool call was actually
 * produced — neither a native `tool_calls` entry nor anything a family grammar parser
 * recovered. Weak/instruction-light models do this more than Qwen. The caller re-prompts with
 * `buildPhantomRetryPrompt`, capped by `DEFAULT_PHANTOM_RETRY_CAP` retries per turn so a model
 * that keeps announcing without calling cannot loop forever.
 */
export interface PhantomToolUseInput {
    /** Assistant visible text for this turn, after any family-grammar markup has been stripped. */
    text: string;
    /** True when at least one real tool call (native or family-recovered) was produced. */
    hasToolCalls: boolean;
    toolNames: ReadonlySet<string>;
}
export interface PhantomToolUseResult {
    isPhantom: boolean;
    matchedToolName?: string;
    reason?: string;
}
export declare function detectPhantomToolUse(input: PhantomToolUseInput): PhantomToolUseResult;
export declare const DEFAULT_PHANTOM_RETRY_CAP = 2;
export declare function shouldRetryPhantomToolUse(retriesSoFar: number, cap?: number): boolean;
export declare function buildPhantomRetryPrompt(toolName: string): string;
