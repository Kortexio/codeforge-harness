/**
 * Debounced workspace index + optional semantic embedding refresh.
 */
import * as vscode from 'vscode';
/** Fires after each successful refresh (lexical ± embeddings). */
export declare const onWorkspaceIndexReady: vscode.Event<{
    indexed: number;
    embedded: number;
}>;
export declare function refreshWorkspaceIndex(opts?: {
    embeddings?: boolean;
}): Promise<{
    indexed: number;
    embedded: number;
}>;
/** Start FileSystemWatcher + initial index. Returns disposables. */
export declare function startWorkspaceIndexWatcher(context: vscode.ExtensionContext): vscode.Disposable[];
export declare function stopWorkspaceIndexWatcherForTests(): void;
