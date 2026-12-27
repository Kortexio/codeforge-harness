/**
 * Pure tool-protocol history hygiene (OpenAI-compat + Anthropic).
 * Kept free of vscode so unit tests can import it directly.
 */
export type ToolHistoryMessage = {
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string | Array<{
        type: string;
        text?: string;
    }>;
    tool_call_id?: string;
    name?: string;
    tool_calls?: Array<{
        id: string;
        type: 'function';
        function: {
            name: string;
            arguments: string;
        };
    }>;
};
/**
 * Drop tool messages whose tool_call_id is not owned by the preceding assistant tool_calls.
 * Useful orphan bodies (build/test output) become a short user note.
 */
export declare function dropOrphanToolResults(messages: ToolHistoryMessage[]): number;
/** Fill missing tool results for assistant tool_calls. */
export declare function repairMissingToolResults(messages: ToolHistoryMessage[]): number;
/**
 * 1) Drop orphan tool results
 * 2) Fill missing tool results
 * 3) Reorder tool results contiguously after their assistant turn
 */
export declare function normalizeToolProtocolHistory(messages: ToolHistoryMessage[]): number;
/**
 * Gateways such as llama-server re-parse every `tool_calls[].function.arguments` in the request
 * and reject the whole request (HTTP 500) when one of them is not a JSON object. A truncated
 * write kept verbatim in history therefore fails every later round, including retries.
 * Valid arguments pass through untouched; invalid ones are repaired (long strings clipped) or
 * replaced by a small valid stand-in.
 */
export declare function toWireToolArguments(raw: string, repair?: (raw: string) => Record<string, unknown>): string;
/**
 * Mid-compact must not start the kept tail on a lone tool message
 * (orphan tool_result after digest drops the owning assistant).
 */
export declare function safeMidCompactTailStart(messages: ToolHistoryMessage[], preferFrom: number): number;
/** Soft: shrink older tool results in-place. */
export declare function softCompactToolResults(messages: ToolHistoryMessage[], maxChars: number, keepRecent?: number, minReadChars?: number): ToolHistoryMessage[];
/** Tool-result texts only. Soft compact is a no-op when this stays equal. */
export declare function toolResultTexts(messages: Array<{
    role: string;
    content?: unknown;
}>): string[];
export declare function sameToolResultText(before: Array<{
    role: string;
    content?: unknown;
}>, after: Array<{
    role: string;
    content?: unknown;
}>): boolean;
/**
 * Recent tool lines for a hard compact. The latest edit/apply_patch miss keeps its
 * numbered window (up to 4000 chars). Other results stay at 900.
 */
export declare function recentToolsForCompaction(messages: ToolHistoryMessage[], opts?: {
    recent?: number;
    defaultChars?: number;
    missChars?: number;
}): string;
/** Mid: collapse older turns into one digest user message; keep a safe contiguous tail. */
export declare function midCompactMessages(messages: ToolHistoryMessage[], systemContent: string, opts?: {
    readLedger?: string;
}): ToolHistoryMessage[];
/**
 * Build a compact ledger of files already read: `path: L1-120, L300-380`.
 * `windows` maps path → list of inclusive [start, end] line ranges.
 */
export declare function formatReadLedger(windows: Map<string, Array<{
    start: number;
    end: number;
}>> | Record<string, Array<{
    start: number;
    end: number;
}>>): string;
/**
 * Filter Anthropic tool_result blocks so none reference a tool_use_id
 * that is not in the immediately preceding assistant message.
 */
export declare function filterAnthropicToolResults(converted: Array<Record<string, unknown>>): Array<Record<string, unknown>>;
