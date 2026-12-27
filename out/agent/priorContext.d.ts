import type { ToolTraceEntry } from '../sessions/sessionStore';
/** Old harness inserted this as a fake assistant turn. Models copy it instead of working. */
export declare const HARNESS_ACK = "Understood \u2014 I have the earlier paths and recent tool results.";
export declare function isHarnessAckEcho(text: string): boolean;
/**
 * Cursor-style continuity on "continua":
 * - Full path index (names only) so the model knows what was already explored
 * - Optional rolling summary
 * - Full bodies only for a small hot set (since last write, or last few tools) — never dump 100+ tours
 */
export declare function buildPriorAgentTranscript(traces: ToolTraceEntry[], budgetChars: number, contextBudget?: number, rollingSummary?: string): string | null;
