/**
 * One character ceiling for the memory blocks injected into the system prompt
 * (prior transcript, work records, environment). Proportional to the context
 * window so a 16k model is not handed a fixed 9k dump.
 */
export declare function memoryBlocksCharBudget(contextTokens: number): number;
/**
 * Keep blocks in order until the shared ceiling is full. Later blocks are
 * dropped first so the prior transcript wins over a long checkpoint.
 */
export declare function fitMemoryBlocks(blocks: string[], cap: number): string[];
