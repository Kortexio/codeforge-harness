/**
 * Memory scopes + provider interface (P0-6).
 * Native project/session wiki remains the default provider.
 */
export interface ScopeContext {
    workspaceRoot?: string;
    sessionId?: string;
    task?: string;
    extras?: Record<string, unknown>;
}
export interface MemoryScope {
    id: string;
    title: string;
    resolveKey(ctx: ScopeContext): string | undefined;
    storagePath(key: string): string;
    injectPolicy: 'always' | 'when-relevant' | 'on-demand';
}
export interface TemporalFactInput {
    key: string;
    value: string;
    reason?: string;
    validFrom?: string;
    validTo?: string;
}
export interface MemoryHit {
    scope: string;
    key: string;
    page?: string;
    title?: string;
    snippet: string;
    score?: number;
}
export interface IMemoryProvider {
    read(scope: string, key: string, page?: string): Promise<string | undefined>;
    write(scope: string, key: string, page: string, content: string): Promise<void>;
    search(query: string, scopes?: string[]): Promise<MemoryHit[]>;
    fact(scope: string, key: string, fact: TemporalFactInput): Promise<void>;
    forget(scope: string, key: string, page?: string): Promise<void>;
}
export interface Disposable {
    dispose(): void;
}
export declare class MemoryScopeRegistry {
    private readonly scopes;
    register(scope: MemoryScope): Disposable;
    list(): MemoryScope[];
    get(id: string): MemoryScope | undefined;
}
export declare function getMemoryScopeRegistry(): MemoryScopeRegistry;
export declare function setMemoryProvider(provider: IMemoryProvider): void;
export declare function getMemoryProvider(): IMemoryProvider;
/** Prefer active provider; if unset, return undefined (caller may use wiki directly). */
export declare function tryGetMemoryProvider(): IMemoryProvider | undefined;
