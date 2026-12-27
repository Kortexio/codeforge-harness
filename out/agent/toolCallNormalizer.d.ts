/**
 * Structural tool-call normalization at the model↔harness boundary.
 * Fixed alias tables + schema coercion — not intent sniffing.
 */
export type JsonSchemaLike = {
    type?: string | string[];
    properties?: Record<string, JsonSchemaLike>;
    required?: string[];
};
export type NormalizeToolCallInput = {
    name: string;
    args: Record<string, unknown>;
    activeToolNames: Iterable<string>;
    workspaceRoot?: string;
    toolSchemas?: Record<string, JsonSchemaLike>;
};
export type NormalizeToolCallResult = {
    name: string;
    args: Record<string, unknown>;
    notes: string[];
    error?: string;
    /** Argument keys that carried a leaked XML parameter marker (repaired or refused). */
    leakedArgs?: string[];
};
/** Fold case / `_` / `-` for alias lookup. */
export declare function foldToolToken(s: string): string;
/** Normalize a path-like string for the workspace. */
export declare function normalizeWorkspacePath(raw: unknown, workspaceRoot?: string): string;
/**
 * Resolve a model-emitted tool name to an active canonical tool, or leave as-is.
 */
export declare function resolveToolName(rawName: string, activeToolNames: Iterable<string>): {
    name: string;
    aliasedFrom?: string;
};
export declare function normalizeToolCall(input: NormalizeToolCallInput): NormalizeToolCallResult;
