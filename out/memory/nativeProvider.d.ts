/**
 * Native wiki-backed memory provider (default for P0-6).
 */
import { IMemoryProvider, MemoryHit, TemporalFactInput } from './scopes';
export declare function registerNativeMemoryScopes(workspaceRoot?: string): void;
export declare class NativeWikiMemoryProvider implements IMemoryProvider {
    private readonly workspaceRoot?;
    constructor(workspaceRoot?: string | undefined);
    read(scope: string, key: string, page?: string): Promise<string | undefined>;
    write(scope: string, key: string, page: string, content: string): Promise<void>;
    search(query: string, _scopes?: string[]): Promise<MemoryHit[]>;
    fact(scope: string, _key: string, fact: TemporalFactInput): Promise<void>;
    forget(_scope: string, _key: string, _page?: string): Promise<void>;
}
