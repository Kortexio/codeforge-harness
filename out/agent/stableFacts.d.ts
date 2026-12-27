/**
 * Canonical session facts that survive LLM compaction.
 */
export interface StableFacts {
    projectRoots: string[];
    keyPaths: string[];
    stackHints: string[];
    decisions: string[];
    openErrors: string[];
    updatedAt: number;
}
export declare function emptyStableFacts(): StableFacts;
export declare function normalizeFacts(input?: Partial<StableFacts> | null): StableFacts;
/** Rejects prose that leaked into keyPaths (e.g. ADVICE sentences parsed as list entries). */
export declare function isPlausiblePath(p: string): boolean;
export declare function mergeStableFacts(prev: StableFacts | undefined, next: Partial<StableFacts>): StableFacts;
/** Extract / update facts from a tool call result. */
export declare function extractFactsFromTool(prev: StableFacts | undefined, tool: string, args: Record<string, unknown>, output: string, success: boolean, workspaceRoot?: string): StableFacts;
export declare function formatStableFactsBlock(facts: StableFacts): string;
