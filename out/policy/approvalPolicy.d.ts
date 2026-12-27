/**
 * Persist HITL approvals: once / session / always.
 * Cursor-like "Allow all file edits" for write/rename/delete.
 */
import * as vscode from 'vscode';
/** File-modification tools that share "Allow all edits". */
export declare const EDIT_TOOLS: Set<string>;
/**
 * In-IDE browser tools share one grant (Cursor-like): approving browser once
 * covers navigate/click/type/… Computer_* stays separately gated.
 */
export declare const BROWSER_TOOLS: Set<string>;
/** Family key stored in autoApprove / sessionAllowed for all BROWSER_TOOLS. */
export declare const BROWSER_FAMILY = "browser";
export type PermissionLevel = 'default' | 'assisted' | 'allowAll';
export declare class ApprovalPolicy {
    private readonly context;
    private readonly sessionAllowed;
    private sessionAllowAllEdits;
    private sessionAllowAllBrowser;
    constructor(context: vscode.ExtensionContext);
    globalAllowAllEnabled(): boolean;
    private alwaysAllowed;
    /** Setting or persisted "always allow all file edits". */
    autoApproveEditsEnabled(): boolean;
    /** Setting or family key `browser` in autoApprove. */
    autoApproveBrowserEnabled(): boolean;
    isBrowserTool(tool: string): boolean;
    isAutoApproved(tool: string): boolean;
    remember(tool: string, scope: 'once' | 'session' | 'always'): Promise<void>;
    setGlobalAllowAll(enabled: boolean): Promise<void>;
    /** Cursor-like: allow all file edits for session or forever. */
    allowAllEdits(scope: 'session' | 'always'): Promise<void>;
    /** Cursor-like: allow the whole in-IDE browser family for session or forever. */
    allowAllBrowser(scope: 'session' | 'always'): Promise<void>;
    /** Session grant for edits, shell and browser. Allow all (`codeforge.ai.allowAll`) covers every tool, including the desktop. */
    allowAutoSession(): Promise<void>;
    clearSession(): void;
    /** Composer permission chip level (does not replace Ask mode). */
    getPermissionLevel(_mode?: string): PermissionLevel;
    /**
     * Apply permission chip. Returns the agent mode to keep (always agent for
     * Default/Assisted/Allow all — Auto is no longer a mode).
     */
    applyPermissionLevel(level: PermissionLevel): Promise<'agent'>;
    cyclePermissionLevel(current: PermissionLevel): PermissionLevel;
    revokeAlways(tool: string): Promise<void>;
    revokeAllEditsAlways(): Promise<void>;
    revokeAllBrowserAlways(): Promise<void>;
    revokeAllPermissions(): Promise<void>;
    /** Move legacy globalState approval lists into workspace settings once. */
    migrateLegacyGlobalState(): Promise<void>;
}
export declare function initApprovalPolicy(context: vscode.ExtensionContext): ApprovalPolicy;
export declare function getApprovalPolicy(): ApprovalPolicy;
