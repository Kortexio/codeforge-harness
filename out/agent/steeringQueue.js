"use strict";
/**
 * Messages typed while the agent is running (Cursor / Codex):
 * Steer is injected before the next model request in this turn.
 * Follow-up, and any steer the turn never consumed, starts the next turn in the same chat.
 * A user message is not a subagent.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SteeringQueue = void 0;
class SteeringQueue {
    items = [];
    push(kind, text, id = `${Date.now()}-${this.items.length}`, mode) {
        const trimmed = text.trim();
        if (!trimmed)
            return undefined;
        const item = { id, text: trimmed, kind, mode };
        this.items.push(item);
        return item;
    }
    remove(id) {
        this.items = this.items.filter(item => item.id !== id);
    }
    clear() {
        this.items = [];
    }
    /** Take every steering note, leaving follow-ups in place. */
    drainSteering() {
        const notes = this.items.filter(item => item.kind === 'steer').map(item => item.text);
        this.items = this.items.filter(item => item.kind !== 'steer');
        return notes;
    }
    /** Next follow-up, if the agent has stopped. Steering is not returned here. */
    shiftFollowUp() {
        const index = this.items.findIndex(item => item.kind === 'followup');
        if (index < 0)
            return undefined;
        const [next] = this.items.splice(index, 1);
        return next;
    }
    /**
     * Turn ended. A steer that missed the last model round becomes the next turn
     * in this chat (ahead of follow-ups). Nothing the user typed is dropped.
     */
    takeNextAfterTurn() {
        const steers = this.items.filter(item => item.kind === 'steer');
        const rest = this.items.filter(item => item.kind !== 'steer');
        this.items = [
            ...steers.map(item => ({ ...item, kind: 'followup' })),
            ...rest,
        ];
        return this.shiftFollowUp();
    }
}
exports.SteeringQueue = SteeringQueue;
//# sourceMappingURL=steeringQueue.js.map