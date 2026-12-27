/**
 * Session wiki — Markdown pages + working memory that survive compaction.
 */
import { StableFacts } from '../agent/stableFacts';
export interface WorkingMemory {
    objective: string;
    plan: string[];
    recentTools: string[];
    blockers: string[];
    items: string[];
}
export interface WikiPage {
    id: string;
    title: string;
    content: string;
    updatedAt: string;
}
export interface SessionWiki {
    sessionId: string;
    pages: WikiPage[];
    workingMemory: WorkingMemory;
    stableFacts: StableFacts;
    index: string;
    updatedAt: string;
}
export declare function emptySessionWiki(sessionId: string, objective?: string): SessionWiki;
export declare class SessionWikiStore {
    private cache;
    load(sessionId: string): Promise<SessionWiki>;
    save(wiki: SessionWiki): Promise<void>;
    ensure(sessionId: string, objective?: string): Promise<SessionWiki>;
    upsertPage(sessionId: string, id: string, title: string, content: string): Promise<WikiPage>;
    setWorkingMemory(sessionId: string, patch: Partial<WorkingMemory>): Promise<WorkingMemory>;
    pushTool(sessionId: string, toolName: string): Promise<void>;
    setStableFacts(sessionId: string, facts: StableFacts): Promise<void>;
    formatForPrompt(wiki: SessionWiki, maxChars?: number): string;
}
export declare function getSessionWikiStore(): SessionWikiStore;
