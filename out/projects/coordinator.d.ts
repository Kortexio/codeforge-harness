/**
 * Local Projects coordinator: confirmed threads, worktrees, harness file copy, merge.
 */
export interface ProjectThread {
    id: string;
    title: string;
    folder: string;
    status: 'proposed' | 'confirmed' | 'running' | 'completed' | 'failed' | 'conflict';
    report?: string;
}
export interface ProjectPlan {
    id: string;
    objective: string;
    workspace: string;
    confirmed: boolean;
    threads: ProjectThread[];
}
export declare function projectsDir(workspace: string): string;
export declare function writeProjectPlan(plan: ProjectPlan): void;
export declare function readProjectPlan(workspace: string, id: string): ProjectPlan | undefined;
export declare function proposeThreads(objective: string, titles: string[]): ProjectThread[];
export declare function confirmPlan(plan: ProjectPlan): ProjectPlan;
export declare function createThreadWorktree(workspace: string, threadId: string): string;
export interface MergeConflict {
    path: string;
    threads: string[];
}
export declare function mergeThreadDiffs(workspace: string, threads: Array<{
    id: string;
    folder: string;
}>): {
    merged: string[];
    conflicts: MergeConflict[];
};
export declare function runWorkspaceOracle(workspace: string): {
    ok: boolean;
    log: string;
};
export declare function startConfirmedThreads(plan: ProjectPlan, cap: number, runThread: (thread: ProjectThread, plan: ProjectPlan) => Promise<{
    ok: boolean;
    report: string;
}>): Promise<ProjectPlan>;
export declare function finishConfirmedPlan(plan: ProjectPlan): {
    plan: ProjectPlan;
    merged: string[];
    conflicts: MergeConflict[];
    oracle: {
        ok: boolean;
        log: string;
    };
};
