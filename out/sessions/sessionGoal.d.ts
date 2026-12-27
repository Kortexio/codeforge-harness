/**
 * Session goal persisted until oracle evidence marks it done, or the reopen cap marks it blocked.
 */
export type GoalStatus = 'open' | 'done' | 'blocked';
export interface SessionGoal {
    text: string;
    status: GoalStatus;
}
export declare function normalizeGoal(raw: unknown): SessionGoal | undefined;
export declare function formatGoalPrompt(goal: SessionGoal | undefined): string;
export declare function applyGoalToTask(task: string, goal: SessionGoal | undefined): string;
