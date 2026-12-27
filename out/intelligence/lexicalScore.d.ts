/**
 * Multi-term lexical scoring for retrieve (pure — no vscode, unit-testable).
 */
export interface LexicalFile {
    path: string;
    text: string;
}
export interface LexicalHit {
    path: string;
    startLine: number;
    text: string;
    score: number;
}
export declare function queryTerms(query: string, max?: number): string[];
export declare function minTermsRequired(termCount: number): number;
export declare function scoreFileText(file: LexicalFile, terms: string[], opts?: {
    phrase?: string;
    maxHits?: number;
    contextLines?: number;
    minTerms?: number;
}): LexicalHit[];
/** Rank hits across files; relaxes to single-term matches when nothing clears the threshold. */
export declare function lexicalSearch(files: LexicalFile[], query: string, k: number): LexicalHit[];
