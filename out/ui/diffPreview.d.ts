/**
 * CodeForge AI - Diff Preview
 *
 * Shows multi-file diff for AI changes before applying.
 */
import * as vscode from 'vscode';
export interface FileChange {
    path: string;
    type: 'create' | 'modify' | 'delete' | 'rename';
    oldPath?: string;
    oldContent?: string;
    newContent?: string;
}
export declare class DiffPreview {
    private static panel;
    /**
     * Show diff preview for changes
     */
    static show(changes: FileChange[]): Promise<{
        accepted: string[];
        rejected: string[];
    }>;
    /**
     * Show inline diff for a single file
     */
    static showSingleFileDiff(originalUri: vscode.Uri, modifiedUri: vscode.Uri, title: string): Promise<void>;
    private static getHtmlContent;
    private static escapeHtml;
    private static escapeAttr;
}
