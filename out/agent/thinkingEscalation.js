"use strict";
/**
 * Structural thinking escalation: after a stumble, the next model round thinks.
 * Events come from tool/oracle outcomes — never from user/assistant text matchers.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createThinkingEscalation = createThinkingEscalation;
function createThinkingEscalation(opts) {
    const max = Math.max(0, opts?.maxPerTurn ?? 6);
    const enabled = opts?.enabled !== false;
    let pending = false;
    let used = 0;
    return {
        note(event) {
            if (!enabled)
                return;
            if (used >= max)
                return;
            void event;
            pending = true;
        },
        nextRoundThinks() {
            if (!enabled || !pending || used >= max) {
                pending = false;
                return false;
            }
            pending = false;
            used += 1;
            return true;
        },
        escalatedCount() {
            return used;
        },
        remaining() {
            return Math.max(0, max - used);
        },
    };
}
//# sourceMappingURL=thinkingEscalation.js.map