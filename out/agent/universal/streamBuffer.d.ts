/**
 * Buffers a tail of streamed assistant text so a grammar marker split across SSE chunks (e.g.
 * `<tool_c` in one chunk, `all>` in the next — one of the root causes in the grammar-leakage
 * survey) is never scanned, or shown to the user, half-formed. Holds back up to `prefixSize`
 * characters (default 1 KB — comfortably larger than any single family marker) behind the
 * emitted text; `maxSize` (default 8 KB) is a hard cap so ordinary prose that merely starts with
 * marker-like characters cannot stall output forever.
 */
export interface StreamBufferOptions {
    /** Tail size held back from emission, in characters. Default 1024 (1 KB). */
    prefixSize?: number;
    /** Hard cap on how large the held-back tail may grow before it is force-flushed. Default 8192 (8 KB). */
    maxSize?: number;
}
export declare class StreamBuffer {
    private held;
    private readonly prefixSize;
    private readonly maxSize;
    constructor(opts?: StreamBufferOptions);
    /** Text currently held back (for marker detection against the full pending tail). */
    pending(): string;
    /**
     * Feed a new chunk. Returns the text now safe to emit (process for family-grammar markers,
     * then show to the user); up to `prefixSize` characters stay held for the next chunk.
     */
    push(chunk: string): string;
    /** True once the held tail has hit `maxSize` — the caller should flush to avoid starving output. */
    isOverCap(): boolean;
    /** Emit everything held (stream end, or `isOverCap()` forcing a flush). Resets the buffer. */
    flush(): string;
}
