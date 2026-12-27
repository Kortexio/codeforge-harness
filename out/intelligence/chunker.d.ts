/**
 * Pure code chunker for workspace index (no vscode).
 * Prefers symbol ranges; falls back to blank-line blocks with overlap.
 */
export interface SymbolSpan {
    name: string;
    kind?: string;
    startLine: number;
    endLine: number;
    /** Parent path segments for nested symbols, e.g. ["CartService"]. */
    parents?: string[];
}
export interface CodeChunk {
    path: string;
    startLine: number;
    endLine: number;
    text: string;
    symbol?: string;
    header: string;
}
export declare function chunkFile(path: string, text: string, symbols?: SymbolSpan[]): CodeChunk[];
