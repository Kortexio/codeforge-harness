"use strict";
/**
 * Playwright session owned by the CodeForge extension.
 * Chromium launches from this package, for any workspace. Never `npm i` in the user project.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.packageDirFromModuleDir = packageDirFromModuleDir;
exports.extensionPackageDir = extensionPackageDir;
exports.bundledBrowsersDir = bundledBrowsersDir;
exports.applyBundledBrowsersPath = applyBundledBrowsersPath;
exports.chromiumInstallSpec = chromiumInstallSpec;
exports.installBundledChromium = installBundledChromium;
exports.setPlaywrightLoaderForTests = setPlaywrightLoaderForTests;
exports.onBrowserMirror = onBrowserMirror;
exports.browserIssues = browserIssues;
exports.clearBrowserIssues = clearBrowserIssues;
exports.headlessFromEnv = headlessFromEnv;
exports.rememberPlaywrightMissing = rememberPlaywrightMissing;
exports.loadPlaywright = loadPlaywright;
exports.activePage = activePage;
exports.ensurePage = ensurePage;
exports.resetBrowserSession = resetBrowserSession;
exports.captureState = captureState;
exports.formatState = formatState;
exports.publishMirror = publishMirror;
exports.refreshRefs = refreshRefs;
exports.refTarget = refTarget;
exports.clickTarget = clickTarget;
exports.fillTarget = fillTarget;
exports.stashVision = stashVision;
exports.listTabs = listTabs;
exports.openTab = openTab;
exports.switchTab = switchTab;
exports.closeTab = closeTab;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const util_1 = require("util");
const observe_1 = require("./observe");
const visionHandoff_1 = require("./visionHandoff");
const execFileAsync = (0, util_1.promisify)(child_process_1.execFile);
let browser = null;
let pages = new Map();
let activeId = '';
let tabSeq = 0;
const issues = [];
const refs = new Map();
let mirrorListener;
let playwrightWarned = false;
let loaderOverride;
/**
 * Extension package root (`extensions/codeforge`).
 * tsc loads `out/browser/session.js` (two levels down). The Windows package loads `dist/extension.js`.
 */
function packageDirFromModuleDir(moduleDir) {
    let dir = moduleDir;
    for (let i = 0; i < 8; i++) {
        if (fs.existsSync(path.join(dir, 'package.json')) && fs.existsSync(path.join(dir, 'bin', 'cli.mjs'))) {
            return dir;
        }
        const parent = path.dirname(dir);
        if (parent === dir)
            break;
        dir = parent;
    }
    const base = path.basename(moduleDir);
    if (base === 'dist' || base === 'out')
        return path.resolve(moduleDir, '..');
    return path.resolve(moduleDir, '..', '..');
}
function extensionPackageDir() {
    return packageDirFromModuleDir(__dirname);
}
/** Chromium shipped next to playwright-core inside the extension package. */
function bundledBrowsersDir() {
    return path.join(extensionPackageDir(), 'node_modules', 'playwright-core', '.local-browsers');
}
/** Point Playwright at the browsers inside the package when they were installed there. */
function applyBundledBrowsersPath() {
    const dir = bundledBrowsersDir();
    if (fs.existsSync(dir))
        process.env.PLAYWRIGHT_BROWSERS_PATH = dir;
}
/** Install Chromium into the extension package, not the user workspace. */
function chromiumInstallSpec() {
    const cwd = extensionPackageDir();
    return {
        command: process.execPath,
        args: [path.join(cwd, 'node_modules', 'playwright', 'cli.js'), 'install', 'chromium'],
        cwd,
        env: {
            ...process.env,
            ELECTRON_RUN_AS_NODE: '1',
            PLAYWRIGHT_BROWSERS_PATH: '0',
        },
    };
}
async function installBundledChromium() {
    const spec = chromiumInstallSpec();
    await execFileAsync(spec.command, spec.args, {
        cwd: spec.cwd,
        env: spec.env,
        timeout: 600_000,
        windowsHide: true,
    });
    applyBundledBrowsersPath();
}
function setPlaywrightLoaderForTests(loader) {
    loaderOverride = loader;
}
function missingBrowserBinary(message) {
    return /Executable doesn't exist|download new browsers/i.test(message);
}
function onBrowserMirror(listener) {
    mirrorListener = listener;
}
function browserIssues() {
    return issues.slice();
}
function clearBrowserIssues() {
    issues.length = 0;
}
function headlessFromEnv() {
    return (process.env.CI === 'true' ||
        process.env.CODEFORGE_HEADLESS === '1' ||
        process.env.CODEFORGE_BENCH === '1');
}
function rememberPlaywrightMissing() {
    if (playwrightWarned)
        return false;
    playwrightWarned = true;
    return true;
}
async function loadPlaywright() {
    applyBundledBrowsersPath();
    if (loaderOverride)
        return loaderOverride();
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires -- bundled with the extension
        return require('playwright');
    }
    catch {
        try {
            // eslint-disable-next-line @typescript-eslint/no-var-requires -- bundled with the extension
            return require('playwright-core');
        }
        catch {
            throw new Error('Playwright is missing from the CodeForge extension. Reinstall the extension dependencies (`npm --prefix extensions/codeforge ci`). Do not add Playwright to the workspace.');
        }
    }
}
function pushIssue(kind, text) {
    const line = text.replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!line)
        return;
    issues.push({ kind, text: line });
    if (issues.length > 40)
        issues.shift();
}
function attachListeners(page) {
    page.on?.('console', arg => {
        const msg = arg;
        const type = typeof msg.type === 'function' ? msg.type() : '';
        if (type !== 'error' && type !== 'warning')
            return;
        const text = typeof msg.text === 'function' ? msg.text() : String(arg);
        pushIssue('console', `${type}: ${text}`);
    });
    page.on?.('pageerror', arg => {
        pushIssue('pageerror', arg instanceof Error ? arg.message : String(arg));
    });
    page.on?.('requestfailed', arg => {
        const req = arg;
        const url = typeof req.url === 'function' ? req.url() : '';
        const fail = typeof req.failure === 'function' ? req.failure()?.errorText : '';
        pushIssue('requestfailed', `${fail || 'failed'} ${url}`.trim());
    });
}
function issueText() {
    if (!issues.length)
        return '';
    return issues
        .slice(-12)
        .map(i => `- ${i.kind}: ${i.text}`)
        .join('\n');
}
function activePage() {
    return pages.get(activeId) ?? null;
}
async function launchChromium(pw, headless) {
    try {
        return await pw.chromium.launch({ headless });
    }
    catch (err) {
        if (loaderOverride)
            throw err;
        const msg = err instanceof Error ? err.message : String(err);
        if (!missingBrowserBinary(msg))
            throw err;
        await installBundledChromium();
        return pw.chromium.launch({ headless });
    }
}
async function pageIsLive(page) {
    try {
        await page.title();
        page.url();
        return true;
    }
    catch {
        return false;
    }
}
function browserIsLive() {
    if (!browser)
        return false;
    if (typeof browser.isConnected === 'function') {
        try {
            return browser.isConnected();
        }
        catch {
            return false;
        }
    }
    return true;
}
async function ensurePage(headless) {
    const existing = activePage();
    if (existing && browserIsLive() && (await pageIsLive(existing))) {
        return existing;
    }
    if (existing || browser) {
        await resetBrowserSession();
    }
    const pw = await loadPlaywright();
    browser = await launchChromium(pw, headless);
    const page = await browser.newPage();
    attachListeners(page);
    tabSeq += 1;
    activeId = `tab-${tabSeq}`;
    pages.set(activeId, page);
    return page;
}
async function resetBrowserSession() {
    for (const page of pages.values()) {
        try {
            await page.close();
        }
        catch {
            /* ignore */
        }
    }
    try {
        await browser?.close();
    }
    catch {
        /* ignore */
    }
    pages = new Map();
    browser = null;
    activeId = '';
    refs.clear();
    issues.length = 0;
}
async function readText(page) {
    try {
        return await page.innerText('body');
    }
    catch {
        return (await page.content()).replace(/<[^>]+>/g, ' ').slice(0, 8000);
    }
}
async function captureState() {
    const page = activePage();
    if (!page)
        return { url: '', title: '', text: '', issues: issueText() };
    let text = '';
    try {
        text = await readText(page);
    }
    catch {
        text = '';
    }
    let title = '';
    try {
        title = await page.title();
    }
    catch {
        title = '';
    }
    return {
        url: page.url(),
        title,
        text: text.slice(0, 12_000),
        issues: issueText(),
    };
}
function formatState(state) {
    return (0, observe_1.formatPageState)(state);
}
function emitMirror(url, title, png) {
    try {
        mirrorListener?.({ url, title, png });
    }
    catch {
        /* panel failures must not fail the tool */
    }
}
async function publishMirror(png) {
    const state = await captureState();
    emitMirror(state.url, state.title, png);
}
function walkA11y(node, out) {
    if (!node || typeof node !== 'object')
        return;
    const row = node;
    if (row.role && row.name) {
        out.push({ id: `e${out.length + 1}`, role: String(row.role), name: String(row.name) });
    }
    for (const child of row.children ?? [])
        walkA11y(child, out);
}
async function refreshRefs(page) {
    refs.clear();
    if (!page.accessibility?.snapshot)
        return '';
    let tree;
    try {
        tree = await page.accessibility.snapshot({ interestingOnly: true });
    }
    catch {
        return '';
    }
    const flat = [];
    walkA11y(tree, flat);
    const lines = [];
    for (const item of flat.slice(0, 40)) {
        refs.set(item.id, { role: item.role, name: item.name });
        lines.push(`- @${item.id} ${item.role} "${item.name}"`);
    }
    return lines.length ? ['Accessibility refs:', ...lines].join('\n') : '';
}
function refTarget(token) {
    const id = token.trim().replace(/^@/, '');
    return refs.get(id);
}
async function clickTarget(page, target) {
    const ref = target.startsWith('@') ? refTarget(target) : undefined;
    if (ref && page.getByRole) {
        await page.getByRole(ref.role, { name: ref.name }).click();
        return;
    }
    await page.click(target);
}
async function fillTarget(page, target, text) {
    const ref = target.startsWith('@') ? refTarget(target) : undefined;
    if (ref && page.getByRole) {
        await page.getByRole(ref.role, { name: ref.name }).fill(text);
        return;
    }
    await page.fill(target, text);
}
function stashVision(png) {
    if (png.length > 1_500_000) {
        (0, visionHandoff_1.setPendingVision)(undefined);
        return;
    }
    (0, visionHandoff_1.setPendingVision)(`data:image/png;base64,${png.toString('base64')}`);
}
function listTabs() {
    return [...pages.keys()].map(id => (id === activeId ? `${id} (active)` : id));
}
async function openTab(headless) {
    await ensurePage(headless);
    if (!browser)
        throw new Error('Browser is not open');
    const page = await browser.newPage();
    attachListeners(page);
    tabSeq += 1;
    const id = `tab-${tabSeq}`;
    pages.set(id, page);
    activeId = id;
    return id;
}
function switchTab(id) {
    if (!pages.has(id))
        return Promise.reject(new Error(`Unknown tab ${id}`));
    activeId = id;
    return Promise.resolve();
}
async function closeTab(id) {
    const page = pages.get(id);
    if (!page)
        throw new Error(`Unknown tab ${id}`);
    await page.close();
    pages.delete(id);
    if (activeId === id) {
        activeId = [...pages.keys()][0] ?? '';
    }
    if (!pages.size)
        await resetBrowserSession();
}
//# sourceMappingURL=session.js.map