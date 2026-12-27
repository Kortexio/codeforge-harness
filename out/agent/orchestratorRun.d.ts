/**
 * Runs an orchestrator plan with the agent loop: one isolated sub-run per item,
 * accepted by the project oracle.
 */
import { type AgentLoopOptions } from './agentLoop';
export interface OrchestrateOptions {
    /** `/cards` or `/plan-run`: run even when the automatic trigger would not. */
    forced?: boolean;
}
/**
 * Orchestrated run. Returns undefined when the request is not a multi-item job
 * (the caller then runs the normal single loop).
 */
export declare function runOrchestrated(opts: AgentLoopOptions, o?: OrchestrateOptions): Promise<string | undefined>;
