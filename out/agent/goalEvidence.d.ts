/**
 * Goal close is decided by oracle evidence. The author model and the transcript judge
 * cannot mark a goal done.
 */
export declare const GOAL_REOPEN_CAP = 3;
export type GoalCloseDecision = {
    status: 'done';
    reason: string;
} | {
    status: 'open';
    reason: string;
    reopen: true;
} | {
    status: 'blocked';
    reason: string;
};
export declare function decideGoalClose(input: {
    wroteFiles: boolean;
    oracleGreen: boolean;
    hasVerifyCommands: boolean;
    oracleNone: boolean;
    reopenCount: number;
    judgeSaysComplete?: boolean;
}): GoalCloseDecision;
/** Judge text may reopen a turn. It never authorizes done. */
export declare function judgeRequestsReopen(judgeText: string): boolean;
