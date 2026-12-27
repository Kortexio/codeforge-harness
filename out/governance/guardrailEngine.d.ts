/**
 * Guardrail guidance helpers for the agent loop (advice-only — does not ban tools).
 */
import { GuardrailRuntimeConfig } from './types';
import { extractBuildErrorLines, isBuildOrTestCommand, isTestCommand } from '../agent/buildSignals';
export { extractBuildErrorLines, isBuildOrTestCommand, isTestCommand };
export declare function isTestFilePath(pathArg: unknown): boolean;
export declare class GuardrailSession {
    cfg: GuardrailRuntimeConfig;
    buildRed: boolean;
    lastBuildErrors: string[];
    writesSinceBuild: number;
    consecutiveFileWrites: number;
    lastWritePath: string | null;
    testRedSeen: boolean;
    implWritesAfterRed: number;
    /** Last build/test command exited 0 and no write happened since. */
    private greenAfterWrites;
    private mutatingWriteSeen;
    constructor(cfg: GuardrailRuntimeConfig);
    refreshConfig(): void;
    /** True when write-first nudges should wait (plan / TDD still pending). */
    shouldDeferAntiExplore(planMode?: boolean): boolean;
    onShellResult(command: unknown, success: boolean, output: string): string | null;
    onSuccessfulWrite(path: unknown): void;
    /**
     * Advice-only: never rejects a tool. Call before/after execution and append to tool output or nudges.
     */
    adviceFor(tool: string, args: Record<string, unknown>): string | null;
    /** @deprecated Always null — tools are no longer hard-blocked by guardrails. */
    blockReason(_tool: string, _args: Record<string, unknown>): string | null;
    /** A test command (or full oracle) exited 0 after the last write — not build-only. */
    hasVerifiedGreen(): boolean;
    /** Mark verified after a full oracle pass (may include build-only oracles). */
    markVerifiedGreen(): void;
    markMutatingWriteAllowed(): void;
    compactStickyExtra(): string;
    antiExploreEnabled(planMode?: boolean): boolean;
}
