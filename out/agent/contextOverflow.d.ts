/**
 * Context-window accounting against the server's real token counts (pure, unit-testable).
 */
export declare function isContextOverflowError(status: number, text: string): boolean;
/** llama.cpp: `{"n_prompt_tokens":32789,"n_ctx":32768}`; OpenAI-style: "... 40000 tokens ... maximum context length is 32768". */
export declare function parseOverflowTokens(text: string): {
    prompt?: number;
    ctx?: number;
};
/** Ratio of real prompt tokens to the chars/4 estimate, smoothed across rounds; only ever rises quickly. */
export declare function updateTokenCalibration(prev: number, estimatedTokens: number, actualPromptTokens?: number): number;
export declare function calibratedTokens(estimatedTokens: number, calibration: number): number;
