/**
 * Review pipeline core: signals → per-file findings → confirmed, deduplicated BUGS.md.
 * Pure — no vscode, no fs.
 */
export interface Finding {
    file: string;
    line: number;
    kind: string;
    evidence: string;
    description: string;
    confidence: number;
    confirmed?: boolean;
}
export interface FileSignal {
    line: number;
    code: string;
    msg: string;
    source: 'build' | 'format' | 'test' | 'lsp';
}
export declare const REVIEW_CHECKLIST: string[];
export declare function isReviewableSource(rel: string): boolean;
/** `path(12,5): warning CS8602: ... [proj]` lines grouped by relative file. */
export declare function parseCompilerSignals(output: string, root: string, source: FileSignal['source']): Map<string, FileSignal[]>;
/**
 * Files to review: those with signals first, then the most referenced by other files
 * (by basename), up to `max`.
 */
export declare function pickCandidateFiles(files: Array<{
    rel: string;
    text: string;
}>, signals: Map<string, FileSignal[]>, max?: number): string[];
export declare function numberLines(text: string): string;
export declare function mapPrompt(opts: {
    file: string;
    numbered: string;
    totalLines: number;
    signals: FileSignal[];
    docs: string[];
}): string;
/** Findings from a map reply: JSON (object or array), else `path:line — text` lines. */
export declare function parseFindings(reply: string, defaultFile: string): Finding[];
/**
 * Confirm a finding against the file: the quoted evidence must exist near the claimed line
 * (the line is corrected to where it is). Without evidence, the claimed line must exist.
 */
export declare function confirmFinding(f: Finding, fileText: string, window?: number): Finding | undefined;
/** One finding per file+line neighbourhood (highest confidence wins). */
export declare function dedupeFindings(findings: Finding[], tolerance?: number): Finding[];
export declare function formatBugsMd(findings: Finding[], meta: {
    files: string[];
    signals: number;
}): string;
