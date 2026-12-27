"use strict";
/**
 * Agent browser tools. Playwright ships with the CodeForge extension and opens
 * Chromium for any workspace. Do not add Playwright to the user project.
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
exports.browserHeadless = browserHeadless;
exports.warnIfPlaywrightMissing = warnIfPlaywrightMissing;
exports.browserNavigate = browserNavigate;
exports.browserSnapshot = browserSnapshot;
exports.browserClick = browserClick;
exports.browserType = browserType;
exports.browserScreenshot = browserScreenshot;
exports.normalizeBrowserKey = normalizeBrowserKey;
exports.browserKey = browserKey;
exports.browserMouse = browserMouse;
exports.browserHover = browserHover;
exports.browserTabs = browserTabs;
exports.browserClose = browserClose;
exports.browserHasPage = browserHasPage;
exports.saveTextSnapshot = saveTextSnapshot;
exports.formatSnapshotForModel = formatSnapshotForModel;
const fs = __importStar(require("fs/promises"));
const vscode = __importStar(require("vscode"));
const agentPrefs_1 = require("../settings/agentPrefs");
const artifacts_1 = require("../storage/artifacts");
const frameStats_1 = require("./frameStats");
const observe_1 = require("./observe");
const session_1 = require("./session");
function browserHeadless() {
    if ((0, session_1.headlessFromEnv)())
        return true;
    try {
        return (0, agentPrefs_1.readAiPref)('browserHeadless', false) === true;
    }
    catch {
        return false;
    }
}
async function warnIfPlaywrightMissing() {
    try {
        await (0, session_1.loadPlaywright)();
    }
    catch (err) {
        if (!(0, session_1.rememberPlaywrightMissing)())
            return;
        const message = err instanceof Error ? err.message : String(err);
        try {
            void vscode.window.showWarningMessage(message);
        }
        catch {
            /* headless */
        }
    }
}
function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
async function page() {
    return (0, session_1.ensurePage)(browserHeadless());
}
async function browserNavigate(url) {
    const target = (0, observe_1.preferLoopbackHostname)(url);
    const p = await page();
    const before = await (0, session_1.captureState)().catch(() => ({ url: '', title: '', text: '' }));
    await p.goto(target, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await delay(200);
    const after = await (0, session_1.captureState)();
    const refs = await (0, session_1.refreshRefs)(p);
    await (0, session_1.publishMirror)();
    const body = (0, observe_1.formatActionWithObservation)({
        actionLine: `Navigated to ${after.url} — title: ${after.title}`,
        before,
        after,
        warnIfUnchanged: false,
    });
    return refs ? `${body}\n\n${refs}` : body;
}
async function browserSnapshot() {
    const p = await page();
    const state = await (0, session_1.captureState)();
    const refs = await (0, session_1.refreshRefs)(p);
    return {
        url: state.url,
        title: state.title,
        text: state.text,
        issues: state.issues,
        refs,
    };
}
async function browserClick(selector) {
    const p = await page();
    const before = await (0, session_1.captureState)();
    await (0, session_1.clickTarget)(p, selector);
    await delay(350);
    const after = await (0, session_1.captureState)();
    await (0, session_1.publishMirror)();
    return (0, observe_1.formatActionWithObservation)({
        actionLine: `Clicked ${selector}.`,
        before,
        after,
        warnIfUnchanged: true,
    });
}
async function browserType(selector, text) {
    const p = await page();
    const before = await (0, session_1.captureState)();
    await (0, session_1.fillTarget)(p, selector, text);
    await delay(200);
    const after = await (0, session_1.captureState)();
    await (0, session_1.publishMirror)();
    return (0, observe_1.formatActionWithObservation)({
        actionLine: `Typed into ${selector}.`,
        before,
        after,
        warnIfUnchanged: true,
    });
}
async function browserScreenshot(sessionId) {
    const p = await page();
    const buf = await p.screenshot({ fullPage: false, type: 'png' });
    (0, session_1.stashVision)(buf);
    const artifact = await (0, artifacts_1.getArtifactStore)().create('screenshot', `browser-${Date.now()}.png`, buf, sessionId);
    await (0, session_1.publishMirror)(buf);
    const after = await (0, session_1.captureState)();
    return [
        `Screenshot saved as artifact ${artifact.id} (${artifact.bytes} bytes) at ${artifact.path}`,
        (0, frameStats_1.describeScreenshotPng)(buf),
        observe_1.CANVAS_FRAME_NOTE,
        '',
        '### After (page state)',
        (0, observe_1.formatPageState)(after, 4000),
    ].join('\n');
}
const KEY_ALIASES = {
    space: 'Space',
    enter: 'Enter',
    return: 'Enter',
    esc: 'Escape',
    escape: 'Escape',
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    tab: 'Tab',
    backspace: 'Backspace',
    shift: 'Shift',
    ctrl: 'Control',
    control: 'Control',
    alt: 'Alt',
    meta: 'Meta',
};
/** Playwright key name. Single characters pass through (`w`, `a`, `s`, `d`). */
function normalizeBrowserKey(raw) {
    const text = raw.trim();
    if (!text || /[\r\n]/.test(text) || text.length > 40)
        return '';
    const alias = KEY_ALIASES[text.toLowerCase()];
    if (alias)
        return alias;
    return text;
}
/** Click the canvas so the page gets a user gesture and the element has focus. */
async function focusCanvas(p) {
    try {
        const canvas = p.locator?.('canvas');
        if (!canvas)
            return;
        if (canvas.click) {
            await canvas.click();
            return;
        }
        await canvas.focus();
    }
    catch {
        /* no canvas, or the click is unsupported */
    }
}
function inputObservation(actionLine, before, after) {
    return [
        (0, observe_1.formatActionWithObservation)({
            actionLine,
            before,
            after,
            warnIfUnchanged: false,
        }),
        'A canvas or WebGL game does not change this text when the picture changes. Call browser_screenshot to see the frame.',
    ].join('\n');
}
async function browserKey(rawKey, opts) {
    const key = normalizeBrowserKey(rawKey);
    if (!key)
        return 'Error: key is required (Enter, Space, Escape, ArrowUp, or a character such as w).';
    const p = await page();
    if (!p.keyboard?.press)
        throw new Error('This Playwright build has no keyboard');
    const action = (opts?.action ?? 'press').trim().toLowerCase();
    const times = Math.min(30, Math.max(1, Math.floor(Number(opts?.times ?? 1) || 1)));
    const hold = Math.min(3000, Math.max(0, Math.floor(Number(opts?.holdMs ?? 200) || 0)));
    const before = await (0, session_1.captureState)();
    await focusCanvas(p);
    if (action === 'down') {
        if (!p.keyboard.down)
            throw new Error('This Playwright build has no keyboard.down');
        await p.keyboard.down(key);
    }
    else if (action === 'up') {
        if (!p.keyboard.up)
            throw new Error('This Playwright build has no keyboard.up');
        await p.keyboard.up(key);
    }
    else if (action === 'hold') {
        if (!p.keyboard.down || !p.keyboard.up)
            throw new Error('This Playwright build has no keyboard hold');
        await p.keyboard.down(key);
        await delay(hold);
        await p.keyboard.up(key);
    }
    else if (action === 'press') {
        // A keydown+keyup in the same tick never reaches a game loop that polls held keys.
        const dwell = 400;
        if (!p.keyboard.down || !p.keyboard.up) {
            for (let i = 0; i < times; i++) {
                await p.keyboard.press(key);
                if (i + 1 < times)
                    await delay(40);
            }
        }
        else {
            for (let i = 0; i < times; i++) {
                await p.keyboard.down(key);
                await delay(dwell);
                await p.keyboard.up(key);
                if (i + 1 < times)
                    await delay(40);
            }
        }
    }
    else {
        return `Error: unknown key action ${action}. Use press, down, up, or hold.`;
    }
    await delay(120);
    const after = await (0, session_1.captureState)();
    const detail = action === 'hold'
        ? `Held ${key} for ${hold} ms.`
        : action === 'press' && times > 1
            ? `Pressed ${key} ${times} times.`
            : `Key ${action} ${key}.`;
    return inputObservation(detail, before, after);
}
function mouseButton(raw) {
    const b = (raw ?? 'left').trim().toLowerCase();
    if (b === 'right' || b === 'middle')
        return b;
    return 'left';
}
async function browserMouse(opts) {
    const p = await page();
    const mouse = p.mouse;
    if (!mouse?.click || !mouse.move || !mouse.down || !mouse.up) {
        throw new Error('This Playwright build has no mouse');
    }
    const action = (opts.action ?? 'click').trim().toLowerCase();
    const button = mouseButton(opts.button);
    const x = Number(opts.x);
    const y = Number(opts.y);
    const needsPoint = action !== 'wheel';
    if (needsPoint && (!Number.isFinite(x) || !Number.isFinite(y))) {
        return 'Error: x and y are required viewport pixels.';
    }
    const before = await (0, session_1.captureState)();
    if (action === 'move') {
        await mouse.move(x, y);
    }
    else if (action === 'down') {
        await mouse.move(x, y);
        await mouse.down({ button });
    }
    else if (action === 'up') {
        await mouse.move(x, y);
        await mouse.up({ button });
    }
    else if (action === 'click') {
        await mouse.click(x, y, { button });
    }
    else if (action === 'drag') {
        const toX = Number(opts.toX);
        const toY = Number(opts.toY);
        if (!Number.isFinite(toX) || !Number.isFinite(toY))
            return 'Error: drag needs to_x and to_y.';
        await mouse.move(x, y);
        await mouse.down({ button });
        await mouse.move(toX, toY);
        await mouse.up({ button });
    }
    else if (action === 'wheel') {
        if (!mouse.wheel)
            throw new Error('This Playwright build has no mouse.wheel');
        if (Number.isFinite(x) && Number.isFinite(y))
            await mouse.move(x, y);
        await mouse.wheel(Number(opts.dx) || 0, Number(opts.dy) || 0);
    }
    else {
        return `Error: unknown mouse action ${action}. Use click, move, down, up, drag, or wheel.`;
    }
    await delay(120);
    const after = await (0, session_1.captureState)();
    const where = Number.isFinite(x) && Number.isFinite(y) ? ` at ${Math.round(x)},${Math.round(y)}` : '';
    return inputObservation(`Mouse ${action}${where} (${button}).`, before, after);
}
async function browserHover(selector) {
    const p = await page();
    const before = await (0, session_1.captureState)();
    if (!p.hover)
        throw new Error('This Playwright build has no hover');
    await p.hover(selector);
    await delay(150);
    const after = await (0, session_1.captureState)();
    return (0, observe_1.formatActionWithObservation)({
        actionLine: `Hovered ${selector}.`,
        before,
        after,
        warnIfUnchanged: false,
    });
}
async function browserTabs(action, id) {
    const act = action.trim().toLowerCase();
    if (act === 'list' || !act) {
        await page();
        return (0, session_1.listTabs)().join('\n') || '(no tabs)';
    }
    if (act === 'new') {
        const created = await (0, session_1.openTab)(browserHeadless());
        await (0, session_1.publishMirror)();
        return `Opened ${created}`;
    }
    if (act === 'switch') {
        if (!id)
            return 'Error: id is required to switch tabs';
        await (0, session_1.switchTab)(id);
        const after = await (0, session_1.captureState)();
        await (0, session_1.publishMirror)();
        return `Switched to ${id}.\n\n### After (page state)\n${(0, observe_1.formatPageState)(after, 2000)}`;
    }
    if (act === 'close') {
        if (!id)
            return 'Error: id is required to close a tab';
        await (0, session_1.closeTab)(id);
        return `Closed ${id}`;
    }
    return `Error: unknown tabs action ${action}`;
}
async function browserClose() {
    await (0, session_1.resetBrowserSession)();
    return 'Browser closed.';
}
function browserHasPage() {
    return (0, session_1.activePage)() !== null;
}
/** Persist a text snapshot as an artifact (no browser required). */
async function saveTextSnapshot(name, content, sessionId) {
    const artifact = await (0, artifacts_1.getArtifactStore)().create('snapshot', name, content, sessionId);
    await fs.access(artifact.path);
    return `Saved snapshot artifact ${artifact.id}`;
}
function formatSnapshotForModel(snap) {
    const state = { url: snap.url, title: snap.title, text: snap.text, issues: snap.issues };
    return `URL: ${snap.url}\nTitle: ${snap.title}\n\n${(0, observe_1.formatPageState)(state)}\n\n(Snapshot is the source of truth for the next click/type. Canvas pixels are in browser_screenshot.)`;
}
//# sourceMappingURL=agent.js.map