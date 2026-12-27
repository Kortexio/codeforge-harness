/**
 * Git intelligence tools (status, diff, log, blame, conflicts, commit message).
 */
export declare function gitStatus(): Promise<string>;
export declare function gitDiff(pathFilter?: string): Promise<string>;
export declare function gitLog(count?: number): Promise<string>;
export declare function suggestCommitMessage(diffHint?: string): Promise<string>;
export declare function gitBlame(filePath: string, startLine?: number, endLine?: number): Promise<string>;
export interface MergeConflict {
    filePath: string;
    startLine: number;
    endLine: number;
    ours: string;
    theirs: string;
    base?: string;
}
export declare function parseMergeConflicts(filePath: string, content: string): MergeConflict[];
export declare function gitConflicts(pathFilter?: string): Promise<string>;
export declare function applyConflictResolution(filePath: string, resolvedContent: string): Promise<string>;
export declare function gitAdd(paths?: string[]): Promise<string>;
export declare function gitCommit(message: string): Promise<string>;
export declare function gitPush(opts?: {
    setUpstream?: boolean;
    remote?: string;
    branch?: string;
}): Promise<string>;
export declare function ghPrCreate(opts: {
    title: string;
    body: string;
    base?: string;
    draft?: boolean;
}): Promise<string>;
