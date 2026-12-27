/**
 * Thin agent state machine for Tasks UI / traces.
 */
export type AgentLifecycleState = 'created' | 'planning' | 'executing' | 'waitingForApproval' | 'compacting' | 'recovering' | 'delegating' | 'completed' | 'failed' | 'cancelled';
export declare class AgentStateMachine {
    private state;
    private history;
    getState(): AgentLifecycleState;
    getHistory(): typeof this.history;
    transition(to: AgentLifecycleState): boolean;
    force(to: AgentLifecycleState): void;
}
