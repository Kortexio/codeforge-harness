"use strict";
/**
 * Thin agent state machine for Tasks UI / traces.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentStateMachine = void 0;
const ALLOWED = {
    created: ['planning', 'cancelled'],
    planning: ['executing', 'cancelled', 'failed'],
    executing: [
        'waitingForApproval',
        'compacting',
        'delegating',
        'recovering',
        'completed',
        'failed',
        'cancelled',
    ],
    waitingForApproval: ['executing', 'cancelled', 'failed'],
    compacting: ['executing', 'failed', 'cancelled'],
    recovering: ['executing', 'failed', 'cancelled'],
    delegating: ['executing', 'failed', 'cancelled'],
    completed: [],
    failed: [],
    cancelled: [],
};
class AgentStateMachine {
    state = 'created';
    history = [];
    getState() {
        return this.state;
    }
    getHistory() {
        return [...this.history];
    }
    transition(to) {
        const allowed = ALLOWED[this.state] ?? [];
        if (!allowed.includes(to)) {
            return false;
        }
        this.history.push({ from: this.state, to, at: new Date().toISOString() });
        this.state = to;
        return true;
    }
    force(to) {
        this.history.push({ from: this.state, to, at: new Date().toISOString() });
        this.state = to;
    }
}
exports.AgentStateMachine = AgentStateMachine;
//# sourceMappingURL=stateMachine.js.map