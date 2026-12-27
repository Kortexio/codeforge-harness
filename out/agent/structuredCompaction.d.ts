/**
 * Structured LLM compaction template (opencode-inspired).
 * Pure helpers — the agent loop owns the LLM call.
 */
export declare const SUMMARY_TEMPLATE = "You MUST use this format for your response (you may omit sections that aren't applicable). Do not include the tags in your response.\n\n## Objective\n- [one or two brief sentences describing what the user is trying to accomplish]\n\n## Requirements\n- [constraints, preferences, requirements, and scope boundaries stated by the user, or \"(none)\"]\n\n## Decisions\n- [decisions already made and why, or \"(none)\"]\n\n## Work State\nBreak the objective into smaller goals and report which are completed, which are being worked on, and which are blocked.\n### Completed\n- [goals that have been completed; otherwise \"(none)\"]\n\n### Active\n- [goals currently being worked on; otherwise \"(none)\"]\n\n### Blocked\n- [anything blocking progress, and why; otherwise \"(none)\"]\n\n## Next Move\n1. [ordered list of next actions, or \"(none)\"]\n\n## Relevant Files\nList the files and directories, other than the current working directory, that another agent would need to open to continue this work. Include at most 15, most important first. Do not list every file that was read or changed. Include paths outside the current working directory when relevant. If none, write \"(none)\".\n- `[file or directory path]`: [brief reason it matters]\n\n## Important Context\n- [facts the next agent cannot continue without and cannot easily find on its own; or \"(none)\"]\n";
export declare const SUMMARY_RULES = "Rules:\n- Keep each section concise. Use terse, single-line bullets, not prose paragraphs or nested lists.\n- Prefer short references over detailed restatement. It is fine to leave out information the next agent can recover from the code or the files listed above.\n- Preserve exact file paths, symbols, commands, error strings, URLs, and identifiers.\n- Carry forward only user questions or requests that remain unanswered or require further action. Do not repeat ones that newer history has answered or resolved. Preserve exact wording when carrying one forward.\n- Preserve consequential workflow state, including whether changes are uncommitted, committed, pushed, under review, or merged.\n- Do not mention the summary process or that context was compacted.";
export declare function buildCompactionPrompt(opts: {
    update: boolean;
    planHint?: string;
}): string;
export declare const COMPACTION_NUDGE = "The previous response did not fill in the required summary template. Do not call tools. Return the summary as text using the exact section headings from the template.";
export declare function looksLikeStructuredSummary(text: string): boolean;
/**
 * Drop the Objective / Work State / Next Move dump from anything the person sees.
 * Self-contained so the chat webview can embed it. Compact still stores the full text.
 */
export declare function stripCheckpointForChat(raw: string): string;
/** First content line under one of our own template headings. */
export declare function sectionFirstLine(text: string, heading: string): string;
/** Objective + Next Move, stored on the session for history search. */
export declare function tldrFromSummary(text: string): string;
/**
 * Split our summary template from the visible reply.
 * Rendering and storage only — the agent loop does not branch on this.
 */
export declare function splitStructuredSummary(text: string): {
    prose: string;
    checkpoint?: string;
};
/** Harness-written verification / open-work facts (not filled by the model summary). */
export type VerificationLedger = {
    lastVerifyCommand?: string;
    lastVerifyError?: string;
    openPlanIds?: string[];
    openTodoIds?: string[];
};
export declare function formatVerificationLedger(ledger?: VerificationLedger): string;
export declare function formatCheckpointUserMessage(summary: string, readLedger?: string, transcriptFile?: string, verificationLedger?: VerificationLedger | string): string;
