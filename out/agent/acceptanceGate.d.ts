/**
 * Disk-only acceptance gate. Activates from harness state and files on disk,
 * never from a new request-text matcher.
 */
export interface AcceptanceDisk {
    hasLock: boolean;
    hasNonCardSpec: boolean;
    cardCount: number;
    testFiles: string[];
}
export interface AcceptanceGateInput {
    agentMode: boolean;
    hasLock: boolean;
    wroteLockableThisTurn: boolean;
    orchestrateCards: boolean;
    startTestsGreen: boolean;
    hasNonCardSpec: boolean;
}
export declare function isEnvSecretPath(relOrAbs: string): boolean;
export declare function envReadRefusal(relPath: string): string;
/** Non-card markdown under docs/ with a ## heading and at least 3 list items. */
export declare function hasNonCardDocsSpec(root: string | undefined): boolean;
export declare function listWorkspaceTestFiles(root: string | undefined): string[];
export declare function inspectAcceptanceDisk(root: string | undefined): AcceptanceDisk;
export declare function shouldActivateAcceptanceGate(input: AcceptanceGateInput): boolean;
export declare function orchestrateCardsForTask(task: string, cardCount: number): boolean;
export declare function runWorkspaceCommand(root: string, command: string, timeoutMs?: number): {
    exitCode: number;
    output: string;
};
/** Stack-derived command for locked test paths. Undefined when no command can be derived. */
export declare function lockedCheckCommand(root: string | undefined, lockedPaths: readonly string[]): string | undefined;
export declare function stackDefaultTestCommand(root: string | undefined): string | undefined;
export declare function startVerificationCommands(root: string | undefined): string[];
/** True only when a recorded oracle or stack test command exists, test files exist, and every command exits 0. */
export declare function startTestsAreGreen(root: string | undefined): boolean;
export declare function productionWriteRefusal(relPath: string): string;
export declare function checksStillGreenRefusal(command: string): string;
export declare function checksNotRunRefusal(): string;
export declare function evaluateGateActivation(opts: {
    workspaceRoot: string | undefined;
    task: string;
    agentMode: boolean;
}): {
    active: boolean;
    disk: AcceptanceDisk;
    startTestsGreen: boolean;
};
