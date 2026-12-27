/**
 * Computer-use availability and the per-turn grant.
 * The per-turn grant is skipped when Allow all is on (see ApprovalPolicy.globalAllowAllEnabled).
 */
export declare function isComputerTool(name: string): boolean;
export declare function isComputerInput(name: string): boolean;
export declare function computerChannelOpen(): boolean;
export declare function computerUnavailableReason(): string | null;
export declare function computerInputBlockedReason(name: string): string | null;
export declare function computerTurnGranted(turnId: string): boolean;
export declare function grantComputerTurn(turnId: string): void;
/** Drops one run's grant, or every grant when no turn id is given. */
export declare function clearComputerGrant(turnId?: string): void;
/** Test hook. */
export declare function setComputerGrantForTests(turnId: string | undefined): void;
