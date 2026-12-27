/**
 * Durable workspace memory for the model: one markdown file per checkpoint
 * and a current plan file. The chat can hide the same text; the next turn
 * reads it back from `.CodeForge/memory/records/`.
 */
export declare const RECORDS_DIRNAME = "records";
export declare const LATEST_RECORD = "latest.md";
export declare const PLAN_RECORD = "plan.md";
export declare function recordsDir(workspaceRoot: string): string;
export declare function recordDigest(body: string): string;
/**
 * Write a structured checkpoint. Identical body does not create another file.
 * Returns the dated path, or undefined when the body is not a checkpoint.
 */
export declare function saveWorkRecord(workspaceRoot: string | undefined, input: {
    body: string;
    task?: string;
    sessionId?: string | null;
}): Promise<string | undefined>;
export declare function renderPlanMarkdown(plan: {
    id: string;
    task: string;
    updatedAt: string;
    items: Array<{
        id: string;
        title: string;
        status: string;
        paths?: string[];
    }>;
    body?: string;
}): string;
/** YAML plan the user can edit. Status values match InternalPlanItemStatus. */
export declare function renderPlanFile(plan: {
    id: string;
    task: string;
    updatedAt: string;
    items: Array<{
        id: string;
        title: string;
        status: string;
        paths?: string[];
    }>;
    body?: string;
}): string;
/** Overwrite the current plan markdown. Dated copy keeps the history. */
export declare function savePlanRecord(workspaceRoot: string | undefined, plan: {
    id: string;
    task: string;
    updatedAt: string;
    items: Array<{
        id: string;
        title: string;
        status: string;
        paths?: string[];
    }>;
    body?: string;
}): Promise<void>;
export declare function clearPlanRecord(workspaceRoot: string | undefined): Promise<void>;
export type WorkRecordsPromptOpts = {
    /** Hard cap for the whole block. Sections are dropped from the bottom. */
    maxChars?: number;
    /**
     * Drop the latest checkpoint body when it is the same text already carried
     * as the rolling summary. The file path stays so the model can re-read it.
     */
    skipCheckpointDigest?: string;
    /** Chat that is running. Another chat's checkpoint is left out of the prompt. */
    sessionId?: string | null;
};
/** Prompt block for this chat's checkpoint. Empty for another chat. */
export declare function formatWorkRecordsForPrompt(workspaceRoot: string | undefined, opts?: WorkRecordsPromptOpts): Promise<string>;
