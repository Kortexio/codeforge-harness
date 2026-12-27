/**
 * Persistent workspace index + hybrid (lexical + semantic) retrieve.
 * Incremental by file hash; vectors in vectors.f32; lexical postings in memory.
 */
import { type CodeChunk } from './chunker';
export interface RetrieveHit {
    path: string;
    startLine: number;
    endLine?: number;
    text: string;
    score?: number;
    source?: 'lexical' | 'semantic' | 'hybrid';
    symbol?: string;
}
export interface IndexEntry {
    path: string;
    hash: string;
    mtimeMs: number;
    size: number;
    preview?: string;
}
/**
 * Paths the index never takes. The editor tree is excluded only when this workspace really holds
 * it (`vscode/product.json`); a `vscode/` folder of any other project stays indexed.
 */
export declare function isExcludedFromIndex(rel: string, editorTreePresent: boolean): boolean;
export declare function pathsNeedingReindex(prev: Array<{
    path: string;
    hash: string;
}>, next: Array<{
    path: string;
    hash: string;
}>): string[];
export declare function ensureWorkspaceIndex(): Promise<{
    indexed: number;
}>;
export declare function contextBadge(keyPaths: string[], retrieved: string[], openRel?: string): {
    indexed: number;
    inContext: number;
};
export declare function getIndexedCount(): number;
export declare function hasSemanticEmbeddings(): boolean;
export declare function getChunkCount(): number;
export declare function retrieveSnippets(query: string, k?: number, opts?: {
    rerank?: boolean;
    candidateK?: number;
    rerankFn?: (prompt: string) => Promise<string>;
}): Promise<RetrieveHit[]>;
/**
 * Build / refresh semantic embeddings for changed chunks (incremental by hash via ensureWorkspaceIndex).
 * Pass forceAll to re-embed every chunk.
 */
export declare function indexEmbeddings(maxFiles?: number, forceAll?: boolean): Promise<number>;
export declare function formatRetrievedBlock(hits: RetrieveHit[]): string;
/** Test helpers */
export declare function resetWorkspaceIndexForTests(): void;
export declare function seedChunksForTests(chunks: CodeChunk[]): void;
