/**
 * Messages typed while the agent is running (Cursor / Codex):
 * Steer is injected before the next model request in this turn.
 * Follow-up, and any steer the turn never consumed, starts the next turn in the same chat.
 * A user message is not a subagent.
 */
export type QueueKind = 'steer' | 'followup';
export interface QueuedTurn {
    id: string;
    text: string;
    kind: QueueKind;
    mode?: string;
}
export declare class SteeringQueue {
    items: QueuedTurn[];
    push(kind: QueueKind, text: string, id?: string, mode?: string): QueuedTurn | undefined;
    remove(id: string): void;
    clear(): void;
    /** Take every steering note, leaving follow-ups in place. */
    drainSteering(): string[];
    /** Next follow-up, if the agent has stopped. Steering is not returned here. */
    shiftFollowUp(): QueuedTurn | undefined;
    /**
     * Turn ended. A steer that missed the last model round becomes the next turn
     * in this chat (ahead of follow-ups). Nothing the user typed is dropped.
     */
    takeNextAfterTurn(): QueuedTurn | undefined;
}
