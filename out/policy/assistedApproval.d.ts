/**
 * Deterministic assisted approval. No LLM classifier.
 * Deny/sandbox run before these rules.
 */
export type AssistedDecision = 'allow' | 'hitl';
export declare function isOutsideWorkspace(workspaceRoot: string | undefined, relOrAbs: string): boolean;
export declare function isManifestTestCommand(command: string): boolean;
export declare function isPublishOrPush(command: string): boolean;
export declare function assistedDecision(tool: string, args: Record<string, unknown>, workspaceRoot: string | undefined): AssistedDecision;
