/**
 * CodeForge AI - Approval Dialog
 *
 * Cursor-like HITL: Accept once, Allow all file edits / browser (session/always), Deny.
 */
export interface ApprovalRequest {
    tool: string;
    arguments: Record<string, unknown>;
    risk: 'low' | 'medium' | 'high' | 'critical';
    reason: string;
    /** Title of the chat session asking. Shown first, so a person with two runs knows which tab asks. */
    sessionTitle?: string;
    workspaceRoot?: string;
}
export interface ApprovalResult {
    approved: boolean;
    scope: 'once' | 'session' | 'always' | 'edits-session' | 'edits-always' | 'browser-session' | 'browser-always';
}
export declare function setUnattendedApprovals(on: boolean): void;
export declare function isApprovalDialogOpen(): boolean;
/** Test hook. */
export declare function setApprovalDialogOpenForTests(open: boolean): void;
export declare class ApprovalDialog {
    static show(request: ApprovalRequest): Promise<ApprovalResult>;
    /** Cursor-style prompts for write / rename / delete. */
    private static showForEdits;
    /** Cursor-style prompts for in-IDE browser_* tools (one grant covers the family). */
    private static showForBrowser;
    private static showGeneric;
    static showQuick(request: ApprovalRequest): Promise<boolean>;
}
