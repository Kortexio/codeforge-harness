/**
 * Hash of lines an agent write added, and a report that scores later git commits.
 */
export declare function lineHash(line: string): string;
/** Lines present in `after` that were not already in `before` (trimmed). */
export declare function addedLines(before: string, after: string): string[];
export declare function recordAddedLines(before: string, after: string, filePath: string, sessionId: string | undefined, model: string | undefined): void;
export interface ScoredCommit {
    sha: string;
    linesAdded: number;
    aiLines: number;
    humanLines: number;
    pct: number;
}
export declare function scoreRecentCommits(repo: string, count?: number): Promise<ScoredCommit[]>;
