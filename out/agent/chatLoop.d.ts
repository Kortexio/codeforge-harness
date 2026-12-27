/**
 * Parse /loop arguments for the IDE session timer.
 * Intervals: 30s, 5m, 1h. `/loop stop` clears the timer.
 */
export interface ChatLoopSpec {
    stop: boolean;
    intervalMs?: number;
    prompt?: string;
}
export declare function parseLoopArgs(args: string): ChatLoopSpec | {
    error: string;
};
