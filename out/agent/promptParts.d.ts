/**
 * Step-1 prompt sizes. The cut waits until a live trace shows which part is largest.
 */
export type PromptPartInput = {
    system: number;
    tools: number;
    task: number;
    priorTranscript: number;
    sessionHistory: number;
    other?: number;
};
export type PromptParts = PromptPartInput & {
    other: number;
    total: number;
};
export declare function promptPartBreakdown(parts: PromptPartInput): PromptParts;
