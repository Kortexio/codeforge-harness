/**
 * Cursor-style browser observe helpers: action success ≠ expected outcome.
 * Compare page state before/after; the model must see the post-action world.
 */
export type PageState = {
    url: string;
    title: string;
    text: string;
    /** Console errors/warnings, page errors, and failed requests collected since navigation. */
    issues?: string;
};
/** Stable fingerprint for "did the UI change?" (not cryptographic). */
export declare function pageStateFingerprint(state: PageState): string;
export declare function pageStateChanged(before: PageState, after: PageState): boolean;
export declare function isLocalAppUrl(url: string): boolean;
/**
 * Vite and most Node servers bind `localhost` (dual-stack). Navigating to
 * `127.0.0.1` on the same port often yields ERR_CONNECTION_REFUSED.
 */
export declare function preferLoopbackHostname(url: string): string;
/** Console/pageerror/requestfailed lines from a Playwright `getSummary` or After-state. */
export declare function collectIssueLinesFromSummary(summary: string): string;
/**
 * Copilot playwright-cli / Cursor verify-in-browser: console errors, pageerror,
 * and failed requests fail the check. Favicon 404 and deprecation warnings do not.
 */
export declare function blockingRuntimeIssueLines(issues: string, url?: string): string[];
export declare function formatPageState(state: PageState, maxChars?: number): string;
/**
 * Tool result after click/type/navigate: short verdict + after-state (source of truth).
 */
export declare function formatActionWithObservation(opts: {
    actionLine: string;
    before: PageState;
    after: PageState;
    /** When false, skip unchanged warning (e.g. navigate always shows after-state). */
    warnIfUnchanged?: boolean;
}): string;
/** Appended to browser_screenshot. The a11y tree does not contain canvas pixels. */
export declare const CANVAS_FRAME_NOTE: string;
