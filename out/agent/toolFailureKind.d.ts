/**
 * Stable English labels for tool failures the model (and thrash metrics) can
 * count without grepping locale-specific stderr. Keep the set small and closed.
 */
export type ToolFailureKind = 'command_not_found' | 'edit_not_found' | 'already_applied' | 'timeout' | 'mcp_failed';
export declare function kindLine(kind: ToolFailureKind): string;
/** Append `kind: …` once if missing. */
export declare function appendKindLine(output: string, kind: ToolFailureKind): string;
export declare function parseKindLine(output: string): ToolFailureKind | undefined;
