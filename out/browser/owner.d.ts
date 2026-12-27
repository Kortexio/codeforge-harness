/**
 * One run drives the browser page at a time. While a browser tool call of one run is in flight,
 * a call from another run gets an error result instead of driving the same page underneath it.
 * Calls without a session id (headless, bench) take no lock.
 */
export declare const BROWSER_BUSY_RESULT = "Error: the browser is in use by another session right now. Retry this call when that call has finished.";
export declare function withBrowserOwner(sessionId: string | undefined, run: () => Promise<string>): Promise<string>;
/** Session id that holds the browser right now (tests and diagnostics). */
export declare function browserOwner(): string | undefined;
