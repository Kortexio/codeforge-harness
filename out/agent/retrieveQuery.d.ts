/**
 * Prefer a clipped tool-error symptom over the raw task when retrieving.
 * Pure (no vscode) so selftests and the loop can share it.
 */
export declare function retrieveQueryForTask(task: string, symptom?: string): string;
