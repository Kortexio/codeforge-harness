/**
 * Concurrency limit per server and model. A llama.cpp server started with --parallel N serves N
 * sequences at once; a round beyond that queues inside the server or fails. Every model round
 * takes a slot here first: the main loop, sub-runs, orchestrator items, planning and compaction.
 */
/**
 * Runs `run` once a slot for `key` is free. `limit` is the number of sequences the server takes
 * at once (values below 1 count as 1). The slot is released on success, on error and on abort.
 */
export declare function withModelSlot<T>(key: string, limit: number, run: () => Promise<T>, signal?: AbortSignal): Promise<T>;
/** Slots in use for a key (tests and diagnostics). */
export declare function modelSlotsInUse(key: string): number;
/** Drops all state (tests only). */
export declare function resetModelSlotsForTests(): void;
