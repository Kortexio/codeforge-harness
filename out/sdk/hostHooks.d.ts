/**
 * Host callbacks for a UI-less SDK. ChatSession installs them for the turn.
 */
export interface ApprovalRequest {
    tool: string;
    arguments: Record<string, unknown>;
    risk: 'low' | 'medium' | 'high' | 'critical';
    reason: string;
    sessionTitle?: string;
    workspaceRoot?: string;
}
export interface ApprovalDecision {
    approved: boolean;
    scope?: 'once' | 'session' | 'always' | 'edits-session' | 'edits-always' | 'browser-session' | 'browser-always';
}
export interface AskUserRequest {
    question: string;
    options?: string[];
    multiple?: boolean;
    allowFreeText?: boolean;
}
export interface HostHooks {
    onApproval?: (request: ApprovalRequest) => Promise<ApprovalDecision> | ApprovalDecision;
    onAskUser?: (request: AskUserRequest) => Promise<string | undefined> | string | undefined;
    onNotify?: (input: {
        title: string;
        message: string;
        level: string;
    }) => Promise<void> | void;
}
export declare function setHostHooks(next: HostHooks): void;
export declare function getHostHooks(): HostHooks;
export declare function clearHostHooks(): void;
