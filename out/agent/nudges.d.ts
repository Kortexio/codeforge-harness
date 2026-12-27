/**
 * Harness messages for protocol events (truncation, budget, oracle) — not intent coaching.
 * Pure (no vscode) so they are unit-testable.
 */
import type { MutationSurface } from './applyPatch';
import type { ContractClass } from './modelProfile';
/** Completion hit max_tokens before a tool call was complete (a technical event). Weak edit/write. */
export declare const LENGTH_CAP_NOTE: string;
/** Length cap while mutate surface is patch-only (no edit tool). */
export declare const LENGTH_CAP_NOTE_PATCH: string;
/** Length cap for strong contract class. */
export declare const LENGTH_CAP_NOTE_STRONG: string;
/** Length cap while finishing in prose (no tool call in progress). */
export declare const LENGTH_CAP_SUMMARY_NOTE: string;
/**
 * Keep tool definitions on the wire (prefix-cache friendly) but forbid further calls.
 * Used when the step budget is exhausted (not for stuck-tool loops — see stuckWrapPrompt).
 */
export declare const MAX_STEPS_PROMPT: string;
/**
 * Soft recovery after an identical-call streak (tools stay on).
 * Market pattern (Codex/Cline): stop the repeat and demand an effect or blocked:.
 */
export declare const IDENTICAL_STALL_RECOVERY: string;
/**
 * Closed-explore streak hit the soft stall threshold: refusals only, no mutation yet.
 * One shot before the hard mistake limit wraps stuck.
 */
export declare const CLOSED_EXPLORE_EFFECT_NOTE: string;
/** Tool result when an explore call repeats. The previous body is not sent again. */
export declare function repeatedExploreRefusal(note: string): string;
export declare function stuckWrapPrompt(cause: string): string;
/**
 * Two length truncations exhausted. Text-only wrap — do not mention repeating tools.
 */
export declare const LENGTH_EXHAUSTED_PROMPT: string;
/**
 * Gateway rejected tool_call.arguments JSON (truncated mid-string, bad quotes, or XML crumbs).
 */
export declare const TRUNCATED_TOOL_JSON_NOTE: string;
export declare const TRUNCATED_TOOL_JSON_NOTE_PATCH: string;
export declare const TRUNCATED_TOOL_JSON_NOTE_STRONG: string;
export declare const TRUNCATED_TOOL_JSON_FINAL_NOTE: string;
export declare const TRUNCATED_TOOL_JSON_FINAL_NOTE_PATCH: string;
export declare const TRUNCATED_TOOL_JSON_FINAL_NOTE_STRONG: string;
/** Pick length-cap recovery text from contract class + mutate surface. */
export declare function lengthCapNote(contractClass: ContractClass, surface: MutationSurface): string;
/** Pick truncated-tool-JSON recovery text. */
export declare function truncatedToolJsonNote(contractClass: ContractClass, surface: MutationSurface, final: boolean): string;
/**
 * Structural one-shot: production code changed after reading a spec (or without touching tests).
 * Built from path sets only — not intent sniffing on reply text.
 */
export declare function specSelfCheckNote(opts: {
    sourcePaths: string[];
    specPaths: string[];
    testPaths: string[];
    /** Harness-owned probe directory (outside the workspace, removed when the run ends). */
    scratchDir?: string;
}): string;
/** Empty reply before any work was done (sent at most twice). */
export declare const EMPTY_TURN_NOTE = "The reply was empty. Continue with the next tool call, or reply with a summary if the task is done.";
/** Model echoed the old fake assistant acknowledgement instead of doing the task. */
export declare const ACK_ECHO_NOTE: string;
/**
 * Protocol: exploration-only tools then prose finish is not done (sent at most twice).
 * Structural — based on tool counts, not user-phrase matchers.
 */
export declare const DIAG_ONLY_FINISH_NOTE: string;
/**
 * Protocol: Agent turn still has open obligation (writes / plan / checklist / unverified).
 * Prose or a batch without submit_and_exit does not finish.
 */
export declare const COMPLETION_TOOL_REMINDER: string;
/** Protocol: submit_and_exit claimed verified without evidence. */
export declare function submitUnverifiedNote(detail: string): string;
/** Protocol: the turn wrote code or updated the checklist and tried to stop with rows still open. */
export declare function todoKeepGoingNote(next: {
    id: string;
    content: string;
}, pendingItems: number): string;
/** Protocol: the turn worked on a saved plan and tried to stop with items still open. */
export declare function planKeepGoingNote(next: {
    id: string;
    title: string;
}, pendingItems: number): string;
/**
 * One-shot: build/test green is not enough for runnable apps — launch and observe.
 * Structural (tool counts) — not reply-text sniffing.
 */
export declare function runtimeVerifyNote(opts?: {
    sourcePaths?: string[];
    scratchDir?: string;
    browserToolsOn?: boolean;
    devServerUrl?: string;
}): string;
/**
 * Finish refused: files changed and the workspace has no recorded verification command.
 * The agent finds it — the harness knows no language or build tool.
 */
/** Finish refused: oracle.json says `none`, but build markers are on disk now. */
export declare const STALE_NONE_NOTE: string;
export declare const NO_VERIFICATION_NOTE: string;
/** Finish refused: the oracle is red. `oracleText` is the formatted oracle result. */
export declare function oracleRejectNote(oracleText: string): string;
/** Written to the transcript log (not the chat reply, not the model). */
export declare function finalReplyNote(kind: 'still-red' | 'unverified' | 'none', detail?: string): string;
/** The model explicitly declares it cannot finish (`blocked: <reason>`). */
export declare function parseBlockedClaim(text: string): string | undefined;
/**
 * A blocked finish that punts a canvas/WebGL page to the user after browser_screenshot
 * already ran. The accessibility tree names the canvas and stays unchanged; the pixels
 * are in the screenshot.
 */
export declare function isCanvasScreenshotPunt(reason: string): boolean;
export declare const CANVAS_SCREENSHOT_BLOCKED_NOTE: string;
/** The model told the user to click or focus the canvas instead of calling browser_key. */
export declare function isUserInputPunt(text: string): boolean;
/** Luminance grid body from a browser_screenshot result, when present. */
export declare function luminanceGrid(toolOutput: string): string | undefined;
/**
 * A finish that states a measurement or a visual change the tool results do not show.
 * Returns the harness note, or undefined when the reply stays inside the evidence.
 */
export declare function unsupportedEvidenceNote(reply: string, toolEvidence: string, grids?: {
    previous?: string;
    latest?: string;
}): string | undefined;
export declare const CANVAS_INPUT_NOTE: string;
export declare const CANVAS_SCREENSHOT_REQUIRED_NOTE: string;
