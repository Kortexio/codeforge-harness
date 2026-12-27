/**
 * Factual tool list recorded when a turn is cancelled.
 * The next turn reads this from the session history.
 */
import type { ChatSession, ToolTraceEntry } from './sessionStore';
export declare function formatCancelledTurn(traces: ToolTraceEntry[], turn: number): string;
export declare function cancelledMessageForSession(session: ChatSession | undefined, turn: number): string;
