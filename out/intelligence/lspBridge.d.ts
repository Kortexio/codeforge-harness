/**
 * LSP / code-intelligence helpers via VS Code language APIs.
 */
export interface SymbolRange {
    name: string;
    kind: string;
    startLine: number;
    endLine: number;
    depth: number;
}
export declare function documentSymbolRanges(filePath: string): Promise<SymbolRange[]>;
export declare function documentSymbols(filePath: string): Promise<string>;
/** Compact outline for read tool: `name (kind) L10-85`. */
export declare function formatOutlineBlock(ranges: SymbolRange[], max?: number): string;
export declare function workspaceSymbols(query: string): Promise<string>;
export declare function findReferences(filePath: string, line: number, character: number): Promise<string>;
export declare function gotoDefinition(filePath: string, line: number, character: number): Promise<string>;
