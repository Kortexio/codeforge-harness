/**
 * Sandbox runtime — shell isolation levels without Docker by default.
 */
export type SandboxLevel = 'safe-local' | 'restricted' | 'isolated' | 'container'
/** No env scrubbing, no blocked-command patterns. Still runs in the workspace cwd. */
 | 'unrestricted';
export declare const SANDBOX_LEVELS: SandboxLevel[];
/**
 * cmd.exe spawn args that keep inner double quotes intact.
 * Without verbatim args Node escapes `"` as `\"`, which cmd passes through literally,
 * so `node -e "..."` evaluates a string literal and exits 0 without running anything.
 */
export declare function cmdExeSpawn(command: string): {
    args: string[];
    windowsVerbatimArguments: true;
};
export declare function isSandboxLevel(value: unknown): value is SandboxLevel;
export interface SandboxOptions {
    cwd: string;
    command: string;
    shell?: string;
    args?: string[];
    level?: SandboxLevel;
    timeoutMs?: number;
    env?: NodeJS.ProcessEnv;
    abortSignal?: AbortSignal;
    onStdout?: (chunk: string) => void;
    onStderr?: (chunk: string) => void;
}
export interface SandboxResult {
    exitCode: number;
    stdout: string;
    stderr: string;
    level: SandboxLevel;
    aborted?: boolean;
    timedOut?: boolean;
}
export declare function hasShellChaining(command: string): boolean;
export declare function scrubEnv(env?: NodeJS.ProcessEnv): NodeJS.ProcessEnv;
export declare function isSafeLocalCommand(command: string): boolean;
export declare function isBlockedCommand(command: string): string | undefined;
export declare function pickSandboxLevel(_command: string, configured: SandboxLevel | undefined): SandboxLevel;
/**
 * Resolve the effective sandbox level from `codeforge.ai.shellSandbox` only.
 * `fullAgentFreedom` always wins as unrestricted.
 */
export declare function resolveSandboxLevel(command: string, opts?: {
    configured?: string | null;
    fullFreedom?: boolean;
}): SandboxLevel;
export declare function runSandboxed(opts: SandboxOptions): Promise<SandboxResult>;
