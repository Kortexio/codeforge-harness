/**
 * Lift Qwen/Hermes-style XML tool markup into OpenAI tool_calls.
 * Structural protocol recovery — not intent sniffing on user chat.
 */
export type LiftedToolCall = {
    id: string;
    type: 'function';
    function: {
        name: string;
        arguments: string;
    };
};
/** Collapse runaway identical tool_calls (same name + arguments) to one. */
export declare function dedupeIdenticalToolCalls(calls: LiftedToolCall[]): LiftedToolCall[];
/** True when content looks like XML tool markup (Qwen/Hermes). */
export declare function looksLikeXmlToolMarkup(text: string): boolean;
/**
 * Parse `<tool_call>…</tool_call>` / `<function=name><parameter=k>v</parameter>` into tool_calls.
 */
export declare function parseXmlToolCalls(text: string): LiftedToolCall[];
