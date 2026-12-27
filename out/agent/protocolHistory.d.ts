/**
 * Cross-turn tool protocol: assemble, normalize, and fit to the prompt budget.
 * Pure — no vscode.
 */
import { type ToolHistoryMessage } from './toolHistory';
export interface ProtocolToolCall {
    id: string;
    type: 'function';
    function: {
        name: string;
        arguments: string;
    };
}
/** One stored protocol row for a user turn. */
export interface ProtocolEntry {
    turn: number;
    role: 'assistant' | 'tool';
    content: string;
    toolCallId?: string;
    name?: string;
    toolCalls?: ProtocolToolCall[];
}
export interface VisibleHistoryMessage {
    role: 'user' | 'assistant';
    content: string;
}
export type ProtocolHistoryMessage = ToolHistoryMessage;
export declare function protocolTurns(entries: ProtocolEntry[] | undefined): Set<number>;
export declare function protocolThroughTurns(entries: ProtocolEntry[] | undefined, userTurnsKept: number): ProtocolEntry[];
/**
 * Interleave stored tool protocol after each user request and before that turn's final reply.
 * Visible history is the chat text. Protocol rows are the tool calls of the same turn index.
 */
export declare function assembleProtocolHistory(visible: VisibleHistoryMessage[], protocol: ProtocolEntry[] | undefined): ProtocolHistoryMessage[];
/** Text the compaction prompt may see. Tool rows and tool-call assistants stay out. */
export declare function textHistoryForCompaction(history: ProtocolHistoryMessage[]): Array<{
    role: 'user' | 'assistant';
    content: string;
}>;
export declare function estimateHistoryTokens(messages: ProtocolHistoryMessage[], toolSchemaChars?: number): number;
/** Index of the last completed user turn. The final message is the current user request. */
export declare function lastCompletedTurnStart(messages: ProtocolHistoryMessage[]): number;
export interface FitHistoryOptions {
    promptBudget: number;
    toolCap: number;
    toolSchemaChars?: number;
}
export interface FitHistoryResult {
    messages: ProtocolHistoryMessage[];
    /** Digest of turns folded away so the caller can store it as the rolling summary. */
    compactedDigest?: string;
}
/**
 * Fit an assembled request to the prompt budget.
 * Recorded tool text stays while the request fits. Older results shrink first.
 * The last completed turn stays unless that turn alone does not fit.
 */
export declare function fitHistoryToPromptBudget(messages: ProtocolHistoryMessage[], opts: FitHistoryOptions): FitHistoryResult;
export declare function tracesForPriorContext<T extends {
    turn?: number;
}>(traces: T[], protocol: ProtocolEntry[] | undefined): T[];
