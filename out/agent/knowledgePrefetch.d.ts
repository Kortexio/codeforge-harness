/**
 * Evidence before the first reply: repository hits, or a web search of the task
 * when the repo does not cover it. The query is the task text (no intent classifier).
 */
import { type RetrieveHit } from '../intelligence/workspaceIndex';
export { retrieveQueryForTask } from './retrieveQuery';
export declare const USEFUL_RETRIEVE_SCORE = 0.05;
export declare function selectUsefulHits(hits: RetrieveHit[]): RetrieveHit[];
export declare function knowledgePrefetchEnabled(): boolean;
export declare function formatRepoHits(hits: RetrieveHit[]): string;
/**
 * Adds evidence to the end of the last tool result, after its clip. No new user turn: the
 * evidence sits next to the tool output it was gathered for. Returns the messages unchanged
 * when there is no tool result to attach to.
 */
export declare function attachEvidenceToLastToolResult<M extends {
    role: string;
    content: unknown;
}>(messages: M[], evidence: string): M[];
export declare function buildKnowledgeMarkdown(opts: {
    task: string;
    /** Literal symptom from the last tool/oracle failure (already clipped). */
    symptom?: string;
    enabled?: boolean;
    /** False in IDE chat (humanInLoop): repository hits only, no public search. */
    allowWeb?: boolean;
    retrieve?: (query: string, k: number) => Promise<RetrieveHit[]>;
    search?: (query: string, maxResults?: number) => Promise<string>;
}): Promise<{
    markdown: string;
    usedWeb: boolean;
    repoHits: number;
}>;
