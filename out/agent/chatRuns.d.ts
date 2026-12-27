/**
 * Admission for one chat run against the server slot limit.
 * The limit is llama.cpp `parallel` once probed, otherwise `codeforge.ai.maxParallelRuns`.
 */
export declare function parallelRunLimit(probed: number | undefined, configured: number | undefined): number;
/** `running` is how many chat runs are already inside a turn. */
export declare function admitChatRun(running: number, limit: number): 'start' | 'queue';
/** With one slot, a running agent keeps the tab bar locked. With more, switching is free. */
export declare function tabSwitchAllowed(limit: number, anyRunning: boolean): boolean;
