/**
 * Playwright session owned by the CodeForge extension.
 * Chromium launches from this package, for any workspace. Never `npm i` in the user project.
 */
import { type PageState } from './observe';
export interface BrowserIssue {
    kind: 'console' | 'pageerror' | 'requestfailed';
    text: string;
}
export interface A11yRef {
    role: string;
    name: string;
}
export interface PageLike {
    goto: (url: string, opts?: {
        waitUntil?: string;
        timeout?: number;
    }) => Promise<unknown>;
    title: () => Promise<string>;
    url: () => string;
    content: () => Promise<string>;
    innerText: (sel: string) => Promise<string>;
    click: (sel: string) => Promise<void>;
    fill: (sel: string, value: string) => Promise<void>;
    screenshot: (opts?: {
        fullPage?: boolean;
        type?: string;
    }) => Promise<Buffer>;
    close: () => Promise<void>;
    on?: (event: string, cb: (arg: unknown) => void) => void;
    hover?: (sel: string) => Promise<void>;
    selectOption?: (sel: string, value: string) => Promise<unknown>;
    waitForTimeout?: (ms: number) => Promise<void>;
    keyboard?: {
        press: (key: string) => Promise<void>;
        down?: (key: string) => Promise<void>;
        up?: (key: string) => Promise<void>;
    };
    mouse?: {
        click?: (x: number, y: number, opts?: {
            button?: 'left' | 'right' | 'middle';
        }) => Promise<void>;
        move?: (x: number, y: number) => Promise<void>;
        down?: (opts?: {
            button?: 'left' | 'right' | 'middle';
        }) => Promise<void>;
        up?: (opts?: {
            button?: 'left' | 'right' | 'middle';
        }) => Promise<void>;
        wheel?: (dx: number, dy: number) => Promise<void>;
    };
    locator?: (sel: string) => {
        focus: () => Promise<void>;
        click?: () => Promise<void>;
    };
    getByRole?: (role: string, opts?: {
        name?: string;
    }) => {
        click: () => Promise<void>;
        fill: (text: string) => Promise<void>;
    };
    accessibility?: {
        snapshot: (opts?: {
            interestingOnly?: boolean;
        }) => Promise<unknown>;
    };
    context?: () => {
        newPage: () => Promise<PageLike>;
        browser?: () => {
            close: () => Promise<void>;
        };
    };
}
interface BrowserLike {
    newPage: () => Promise<PageLike>;
    close: () => Promise<void>;
    isConnected?: () => boolean;
}
type PlaywrightModule = {
    chromium: {
        launch: (opts?: {
            headless?: boolean;
        }) => Promise<BrowserLike>;
    };
};
export interface MirrorFrame {
    url: string;
    title: string;
    png?: Buffer;
}
/**
 * Extension package root (`extensions/codeforge`).
 * tsc loads `out/browser/session.js` (two levels down). The Windows package loads `dist/extension.js`.
 */
export declare function packageDirFromModuleDir(moduleDir: string): string;
export declare function extensionPackageDir(): string;
/** Chromium shipped next to playwright-core inside the extension package. */
export declare function bundledBrowsersDir(): string;
/** Point Playwright at the browsers inside the package when they were installed there. */
export declare function applyBundledBrowsersPath(): void;
/** Install Chromium into the extension package, not the user workspace. */
export declare function chromiumInstallSpec(): {
    command: string;
    args: string[];
    cwd: string;
    env: NodeJS.ProcessEnv;
};
export declare function installBundledChromium(): Promise<void>;
export declare function setPlaywrightLoaderForTests(loader: (() => Promise<PlaywrightModule>) | undefined): void;
export declare function onBrowserMirror(listener: (frame: MirrorFrame) => void): void;
export declare function browserIssues(): BrowserIssue[];
export declare function clearBrowserIssues(): void;
export declare function headlessFromEnv(): boolean;
export declare function rememberPlaywrightMissing(): boolean;
export declare function loadPlaywright(): Promise<PlaywrightModule>;
export declare function activePage(): PageLike | null;
export declare function ensurePage(headless: boolean): Promise<PageLike>;
export declare function resetBrowserSession(): Promise<void>;
export declare function captureState(): Promise<PageState>;
export declare function formatState(state: PageState): string;
export declare function publishMirror(png?: Buffer): Promise<void>;
export declare function refreshRefs(page: PageLike): Promise<string>;
export declare function refTarget(token: string): A11yRef | undefined;
export declare function clickTarget(page: PageLike, target: string): Promise<void>;
export declare function fillTarget(page: PageLike, target: string, text: string): Promise<void>;
export declare function stashVision(png: Buffer): void;
export declare function listTabs(): string[];
export declare function openTab(headless: boolean): Promise<string>;
export declare function switchTab(id: string): Promise<void>;
export declare function closeTab(id: string): Promise<void>;
export {};
