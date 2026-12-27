/**
 * Chat-timeline helpers for agent progress. UI-only — never written into the model prompt.
 */
/** Workspace-relative path when the tool touched a file (for openPath). */
export declare function toolActivityPath(args: Record<string, unknown>): string | undefined;
/** Basename / short pattern / command text for a tool row label. */
export declare function toolActivityTarget(name: string, args: Record<string, unknown>): string | undefined;
/** Protocol / harness noise that must not become a timeline row (host + webview). */
export declare function isProtocolNoiseLabel(label: string): boolean;
/** Live / timeline label while an LLM compact is in flight (Codex/Cline). */
export declare const COMPACTION_STARTED_LABEL = "Compacting context";
/** Visible divider after mid/hard compact finishes. Soft trim stays silent. */
export declare const COMPACTION_DONE_LABEL = "Context compacted";
/**
 * Keep concrete tool verbs + targets. Shorten paths to basename.
 * Cap is applied by the caller.
 */
export declare function shortenLiveStatusLabel(text: string): string;
/**
 * Harness bookkeeping (phase, context loading, thinking spinner, checkpoints) folds into one
 * closed group per turn. Compaction is a market-style visible divider (not folded). Tool rows,
 * thought rows, user-facing prose, and any event the loop marks `attention` stay visible.
 * Decided by event kind and flag only, never by label text.
 */
export declare function isHarnessActivity(ev: {
    kind: string;
    attention?: boolean;
}): boolean;
/** Normalize compact activity labels to the Codex/Cline wording. */
export declare function compactionActivityLabel(toolStatus?: string, label?: string): string;
export declare function phaseActivityId(kind: 'thinking' | 'compact' | 'context', toolCallId?: string): string;
