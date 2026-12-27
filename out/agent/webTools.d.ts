/**
 * Native web_search / web_fetch — no curl required.
 */
export interface WebSearchHit {
    title: string;
    url: string;
    snippet: string;
}
export interface WebSearchDeps {
    fetchImpl?: typeof fetch;
    browserHtml?: (url: string) => Promise<string>;
}
/** Block non-http(s) and link-local metadata. Localhost stays allowed for the app under test. */
export declare function webFetchBlockedReason(raw: string): string | null;
/** DuckDuckGo bot-challenge pages have no result links. */
export declare function isSearchChallenge(html: string): boolean;
export declare function parseDuckDuckGoHtml(html: string, maxResults?: number): WebSearchHit[];
/** DuckDuckGo HTML results (no API key). Challenge pages are errors, never "No results". */
export declare function webSearch(query: string, maxResults?: number, deps?: WebSearchDeps): Promise<string>;
export declare function webFetch(urlArg: string, maxChars?: number): Promise<string>;
