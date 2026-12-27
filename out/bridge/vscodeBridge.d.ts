/**
 * CodeForge AI ↔ VS Code Bridge
 *
 * Connects the embedded AI platform tools to real VS Code APIs
 * (workspace FS, editor, terminal, diagnostics).
 */
import * as vscode from 'vscode';
import { type EditRecorder } from '../agent/editJournal';
export interface BridgeToolCall {
    id: string;
    name: string;
    arguments: Record<string, unknown>;
    abortSignal?: AbortSignal;
    /** Profile knob. Undefined keeps the edit tool default (similar match on). */
    similarEdit?: boolean;
    /** Strong contract: a file under the read cap comes back whole, ignoring a paging window. */
    readWholeWhenFits?: boolean;
}
export interface BridgeToolResult {
    toolCallId: string;
    success: boolean;
    output: string;
    error?: string;
}
/**
 * Executes agent tools against the live VS Code workspace
 */
export declare class VSCodeAIBridge {
    /** Set on a run or sub-run view (withJournal): its edits are recorded here instead of the shared journal. */
    private journalOverride?;
    /** Set on a run view: each written path is leased to this owner (see pathLease). */
    private leaseOwner?;
    private journal;
    /**
     * A view of this bridge that records its edits in `journal`. Used for one sub-run so that
     * parallel sub-runs do not share the turn's journal. Shares every other field with this bridge.
     */
    withJournal(journal: EditRecorder, leaseOwner?: string): VSCodeAIBridge;
    private output;
    constructor(output: vscode.OutputChannel);
    getWorkspaceRoot(): string | undefined;
    /** Agent file tools and shell. A tenant jail replaces the open product folder. */
    getAgentRoot(): string | undefined;
    isAgentJailed(): boolean;
    /** Used when the Extension Development Host opens with no folder. */
    setFallbackWorkspaceRoot(root: string | undefined): void;
    private fallbackWorkspaceRoot;
    /** Open/create the Agent Terminal so the user sees shell streaming before the first command. */
    prepareAgentTerminal(): Promise<void>;
    execute(toolCall: BridgeToolCall): Promise<BridgeToolResult>;
    private dispatch;
    private resolveUri;
    private resolveReadableUri;
    private assertAgentWrite;
    private readFile;
    /** Up to 3 sibling files with similar basenames (for FILE_NOT_FOUND hints). */
    private suggestSimilarPaths;
    private writeFile;
    /** Current text of a workspace file, or undefined when it does not exist. */
    readRaw(filePath: string): Promise<string | undefined>;
    private editFile;
    private applyPatchFile;
    private listDirectory;
    private search;
    private deleteFile;
    private renameFile;
    /** Write raw bytes without journaling (used by Undo / Restore). */
    writeRaw(filePath: string, content: string): Promise<void>;
    /** Delete without journaling (used by Undo / Restore). */
    deleteRaw(filePath: string): Promise<void>;
    private openFile;
    private getDiagnostics;
    private diagnosticsFingerprint;
    private formatDiagnosticsBlock;
    /**
     * After a successful mutate, poll LSP diagnostics every 150ms up to 1.5s
     * until the set differs from the pre-edit fingerprint (or the deadline).
     */
    private pollDiagnosticsAfterEdit;
    private agentPty;
    /** Background servers (dotnet run, etc.) kept alive so the PTY keeps streaming. */
    private backgroundChildren;
    private activeShellChild;
    private ensureAgentTerminal;
    /** Kill foreground + background agent shell processes (Stop). */
    abortRunningShells(): void;
    private runInTerminal;
}
/**
 * Clip shell stdout for the model. Build/test logs keep error signal lines;
 * a green exit keeps only the pass summary. JSON/CLI dumps keep a plain head clip.
 */
export declare function summarizeShellOutput(raw: string, maxChars?: number, exitCode?: number): string;
