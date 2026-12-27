/**
 * Internal model-only plans under `{workspace}/.CodeForge/plans/`.
 * Not shown in the chat UI — harness injects the current item into context.
 */
export declare const PLANS_DIR_REL = ".CodeForge/plans";
export declare const CURRENT_POINTER = "current.json";
export type InternalPlanItemStatus = 'pending' | 'done' | 'skipped';
export interface InternalPlanItem {
    id: string;
    title: string;
    status: InternalPlanItemStatus;
    paths?: string[];
}
export interface InternalPlan {
    version: 1;
    id: string;
    task: string;
    /** Hash of the original task text (first 500 chars, normalized). */
    taskHash: string;
    /** Session that created / owns this plan. */
    sessionId?: string;
    createdAt: string;
    updatedAt: string;
    items: InternalPlanItem[];
    /** Full plan text as the model wrote it (checklist plus anything around it). */
    body?: string;
}
/** Heuristic: user asked for a full project / many files in one go. */
export declare function looksLikeScaffoldTask(task: string): boolean;
export declare function hashTask(task: string): string;
export declare function plansDir(workspaceRoot: string): string;
/** Read todo statuses from a `.plan.md` this repo wrote. */
export declare function parsePlanTodos(text: string): Array<{
    id: string;
    content: string;
    status: string;
}> | undefined;
export declare function readCurrentPlan(workspaceRoot: string): Promise<InternalPlan | undefined>;
export declare function writeInternalPlan(workspaceRoot: string, plan: InternalPlan): Promise<void>;
/** Move current plan to archive/ and clear the pointer. */
export declare function archiveCurrentPlan(workspaceRoot: string): Promise<void>;
export type PlanResolveOpts = {
    task: string;
    sessionId?: string | null;
};
/**
 * The current plan while it has pending items and belongs to this session, whatever the
 * new message says. Finished plans and plans of another session are archived.
 */
export declare function resolveCurrentPlan(workspaceRoot: string, opts: PlanResolveOpts): Promise<InternalPlan | undefined>;
/** `- [ ] title`, `- [x] title`, `- [-] title` (or `1. [ ] title`) lines of a checklist. */
export declare function parsePlanChecklist(content: string): Array<{
    title: string;
    status: InternalPlanItemStatus;
}>;
/**
 * Save the task plan written by the model. The current plan of the same session is updated
 * in place (same id, same file); otherwise the old plan is archived and a new one starts.
 */
export declare function upsertTaskPlan(workspaceRoot: string, opts: {
    task: string;
    sessionId?: string | null;
    content: string;
}): Promise<{
    plan: InternalPlan;
    updated: boolean;
}>;
/** Create a plan from model-generated or harness items (no hard-coded stack seed). */
export declare function createInternalPlan(workspaceRoot: string, opts: {
    task: string;
    sessionId?: string | null;
    items: Array<{
        title: string;
        paths?: string[];
        status?: InternalPlanItemStatus;
    }>;
    body?: string;
}): Promise<InternalPlan>;
/**
 * Ensure a scaffold plan exists for this task/session.
 * Does not inject a hard-coded TS/Vite path list — callers should generate items
 * via a no-tools LLM call when paths are needed. Falls back to title-only items.
 */
export declare function ensureScaffoldPlan(workspaceRoot: string, task: string, sessionId?: string | null, items?: Array<{
    title: string;
    paths?: string[];
}>): Promise<InternalPlan | undefined>;
export declare function formatPlanForPrompt(plan: InternalPlan): string;
export declare function currentPlanItem(plan: InternalPlan): InternalPlanItem | undefined;
/** True when any item of the plan lists this path. */
export declare function planListsPath(plan: InternalPlan, filePath: string): boolean;
/** True when mutate path is allowed by the current item's path gate (or gate is off). */
export declare function pathAllowedByPlan(plan: InternalPlan | undefined, filePath: string): boolean;
/**
 * Mark the pending item done when all its listed paths were written. Items without paths
 * are marked by the model (wiki_write task-plan with `- [x]`), never by an unrelated write.
 * Returns the plan only when an item changed.
 */
export declare function advancePlanAfterWrites(workspaceRoot: string, writtenPaths: Iterable<string>, opts?: PlanResolveOpts): Promise<InternalPlan | undefined>;
/** Parse model JSON for scaffold items. Returns undefined on invalid shape. */
export declare function parseScaffoldPlanJson(raw: string): Array<{
    title: string;
    paths?: string[];
}> | undefined;
