/**
 * Context packet — assembled each LLM round via Context Engine + Memory.
 */
import { RetrieveHit } from '../intelligence/workspaceIndex';
import { StableFacts } from './stableFacts';
import { type ContextBudget } from '../context/engine';
export interface ContextPacketResult {
    markdown: string;
    retrieved: RetrieveHit[];
    badge: {
        indexed: number;
        inContext: number;
    };
    included?: string[];
}
export declare function buildContextPacket(opts: {
    task: string;
    facts?: StableFacts;
    workspaceRoot?: string;
    /** Opt-in RETRIEVE snippets (default false — lean prefill). */
    includeRetrieve?: boolean;
    /** Opt-in workspace prefetch listing (default false). */
    includePrefetch?: boolean;
    retrieveK?: number;
    sessionId?: string;
    budget?: ContextBudget;
    /** Paths touched this run — boost retrieve/ide priority. */
    boostPaths?: string[];
    /** Recent chat history snippet for the history budget slot. */
    historyText?: string;
    /** Optional LLM rerank for retrieve candidates. */
    rerankFn?: (prompt: string) => Promise<string>;
}): Promise<ContextPacketResult>;
