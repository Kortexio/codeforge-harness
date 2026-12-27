/**
 * Context engine — budget allocation, source ranking, assembly.
 */
import { StableFacts } from '../agent/stableFacts';
export type ContextSourceKind = 'system' | 'status' | 'wiki_session' | 'wiki_project' | 'ide' | 'retrieve' | 'git' | 'mcp' | 'history' | 'facts' | 'lessons' | 'extension';
export interface ContextItem {
    text: string;
    priority: number;
}
export interface ContextSource {
    kind: ContextSourceKind;
    priority: number;
    content: string;
    tokensEstimate?: number;
    /** Optional atomic units; low-priority items are dropped whole instead of truncating mid-text. */
    items?: ContextItem[];
    /** When true, never truncate this source's content (status / where we stopped). */
    noTruncate?: boolean;
}
export interface ContextBudget {
    total: number;
    /** Reserved fractions (sum <= 1). */
    alloc: Partial<Record<ContextSourceKind, number>>;
}
export declare const DEFAULT_BUDGET: ContextBudget;
export declare function estimateTokens(text: string): number;
export declare function charsFor(budget: ContextBudget, kind: ContextSourceKind): number;
export declare function rankSources(sources: ContextSource[]): ContextSource[];
export declare function assembleContext(sources: ContextSource[], budget?: ContextBudget): {
    markdown: string;
    usedTokens: number;
    included: ContextSourceKind[];
};
export declare function factsSource(facts?: StableFacts): ContextSource | null;
