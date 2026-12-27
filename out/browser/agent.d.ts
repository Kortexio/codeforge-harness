/**
 * Agent browser tools. Playwright ships with the CodeForge extension and opens
 * Chromium for any workspace. Do not add Playwright to the user project.
 */
export interface BrowserSnapshot {
    url: string;
    title: string;
    text: string;
    issues?: string;
    refs?: string;
}
export declare function browserHeadless(): boolean;
export declare function warnIfPlaywrightMissing(): Promise<void>;
export declare function browserNavigate(url: string): Promise<string>;
export declare function browserSnapshot(): Promise<BrowserSnapshot>;
export declare function browserClick(selector: string): Promise<string>;
export declare function browserType(selector: string, text: string): Promise<string>;
export declare function browserScreenshot(sessionId?: string): Promise<string>;
/** Playwright key name. Single characters pass through (`w`, `a`, `s`, `d`). */
export declare function normalizeBrowserKey(raw: string): string;
export declare function browserKey(rawKey: string, opts?: {
    action?: string;
    times?: number;
    holdMs?: number;
}): Promise<string>;
export declare function browserMouse(opts: {
    action?: string;
    x?: number;
    y?: number;
    toX?: number;
    toY?: number;
    button?: string;
    dx?: number;
    dy?: number;
}): Promise<string>;
export declare function browserHover(selector: string): Promise<string>;
export declare function browserTabs(action: string, id?: string): Promise<string>;
export declare function browserClose(): Promise<string>;
export declare function browserHasPage(): boolean;
/** Persist a text snapshot as an artifact (no browser required). */
export declare function saveTextSnapshot(name: string, content: string, sessionId?: string): Promise<string>;
export declare function formatSnapshotForModel(snap: BrowserSnapshot): string;
