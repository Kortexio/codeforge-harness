/**
 * Gate write/edit/delete/rename/apply_patch targets outside the workspace folder.
 */
export type OutsideWorkspaceMode = 'ask' | 'allow' | 'deny';
export declare function isWriteTool(name: string): boolean;
export declare function resolveWorkspaceAbsolute(workspaceRoot: string | undefined, filePath: string): string;
export declare function pathsOutsideWorkspace(workspaceRoot: string | undefined, paths: string[]): string[];
export declare function readOutsideWorkspaceMode(): OutsideWorkspaceMode;
export declare function allowAllApprovalsEnabled(): boolean;
export declare function assertWorkspaceWriteAllowed(tool: string, paths: string[], workspaceRoot: string | undefined): Promise<void>;
