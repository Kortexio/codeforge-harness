/**
 * Extension context providers for the context engine (P0-8).
 */
export interface ContextChunk {
    id?: string;
    title?: string;
    content: string;
    tokensEstimate?: number;
}
export interface ContextProvider {
    id: string;
    priority: number;
    budgetShare?: number;
    provide(req: {
        task: string;
        openFiles: string[];
    }): Promise<ContextChunk[]>;
}
export interface Disposable {
    dispose(): void;
}
export declare class ContextProviderRegistry {
    private readonly providers;
    register(provider: ContextProvider): Disposable;
    list(): ContextProvider[];
    collect(req: {
        task: string;
        openFiles: string[];
    }): Promise<ContextChunk[]>;
}
export declare function getContextProviderRegistry(): ContextProviderRegistry;
