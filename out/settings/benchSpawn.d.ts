/**
 * The installed editor's process.execPath is CodeForge.exe, not node.
 * Benchmarks spawn that binary, so the child must run as Node.
 */
export declare function isNodeBinary(execPath: string): boolean;
export declare function benchProcessEnv(base: NodeJS.ProcessEnv, execPath: string, extra: NodeJS.ProcessEnv): NodeJS.ProcessEnv;
