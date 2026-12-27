/**
 * Read-only explore agent mode — broad codebase questions only.
 */
import type { AgentModeDefinition } from './agentModes';
export declare const EXPLORE_MODE: AgentModeDefinition;
/** Step budget for an explore sub-run. Unknown values use medium. */
export declare function exploreStepBudget(thoroughness: unknown): number;
/**
 * What the parent model sees after delegate_task.
 * File bodies the child pasted are dropped. The transcript path stays off this text.
 */
export declare function formatSubagentReport(reply: string, toolCount: number): string;
/** Tool names allowed for the explore subagent. */
export declare const EXPLORE_TOOL_NAMES: Set<string>;
