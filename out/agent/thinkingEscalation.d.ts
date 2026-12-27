/**
 * Structural thinking escalation: after a stumble, the next model round thinks.
 * Events come from tool/oracle outcomes — never from user/assistant text matchers.
 */
export type EscalationEvent = 'guardrail_refusal' | 'oracle_red' | 'finish_refused' | 'edit_miss' | 'loop_note';
export type ThinkingEscalation = {
    note(event: EscalationEvent): void;
    /** Consume a one-shot flag: true only for the immediate next round. */
    nextRoundThinks(): boolean;
    /** Rounds that actually escalated this turn. */
    escalatedCount(): number;
    remaining(): number;
};
export declare function createThinkingEscalation(opts?: {
    maxPerTurn?: number;
    enabled?: boolean;
}): ThinkingEscalation;
