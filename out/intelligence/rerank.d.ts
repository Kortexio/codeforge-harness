/**
 * Pure rerank helpers for retrieve (no vscode / no network).
 */
export interface RerankCandidate {
    path: string;
    startLine: number;
    endLine?: number;
    symbol?: string;
    text: string;
}
export declare function buildRerankPrompt(query: string, candidates: RerankCandidate[], keep: number): string;
/**
 * Parse {"keep":[...]} from model output. Falls back to [] on invalid input.
 */
export declare function parseKeepIndices(raw: string, candidateCount: number): number[];
