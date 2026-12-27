/**
 * Project wiki + temporal facts — persisted under {workspace}/.CodeForge/memory/
 */
export interface WikiDocument {
    id: string;
    title: string;
    content: string;
    keywords: string[];
    summary: string;
    category: string;
    createdAt: string;
    updatedAt: string;
}
export interface TemporalFact {
    id: string;
    key: string;
    value: string;
    validFrom: string;
    validTo?: string;
    supersededBy?: string;
    reason?: string;
}
export declare class ProjectWikiStore {
    private docs;
    private facts;
    private root?;
    private ready;
    initialize(workspaceFolder?: string): Promise<void>;
    isReady(): boolean;
    private filePath;
    private load;
    save(): Promise<void>;
    private ensureReady;
    listDocuments(): WikiDocument[];
    getDocument(id: string): WikiDocument | undefined;
    upsertDocument(id: string, title: string, content: string, category?: string): Promise<WikiDocument>;
    search(query: string, limit?: number): WikiDocument[];
    addFact(key: string, value: string, reason?: string): Promise<TemporalFact>;
    supersedeFact(factId: string, newValue: string, reason?: string): Promise<TemporalFact | undefined>;
    currentFacts(asOf?: Date): TemporalFact[];
    formatForPrompt(maxChars?: number): string;
}
export declare function getProjectWikiStore(): ProjectWikiStore;
export declare function initProjectWiki(workspaceFolder?: string): Promise<ProjectWikiStore>;
/** Ensure wiki is bound to the current workspace (no-op if already ready for that root). */
export declare function ensureProjectWiki(workspaceFolder?: string): Promise<ProjectWikiStore>;
