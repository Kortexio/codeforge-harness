"use strict";
/**
 * Persist HITL approvals: once / session / always.
 * Cursor-like "Allow all file edits" for write/rename/delete.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApprovalPolicy = exports.BROWSER_FAMILY = exports.BROWSER_TOOLS = exports.EDIT_TOOLS = void 0;
exports.initApprovalPolicy = initApprovalPolicy;
exports.getApprovalPolicy = getApprovalPolicy;
const agentPrefs_1 = require("../settings/agentPrefs");
const sessionContext_1 = require("../storage/sessionContext");
const GLOBAL_KEY = 'codeforge.ai.approvals.always';
const EDITS_ALWAYS_KEY = 'codeforge.ai.approvals.editsAlways';
const MIGRATED_KEY = 'codeforge.ai.approvals.migratedToSettings';
/** File-modification tools that share "Allow all edits". */
exports.EDIT_TOOLS = new Set(['edit', 'write', 'apply_patch', 'rename', 'delete']);
/**
 * In-IDE browser tools share one grant (Cursor-like): approving browser once
 * covers navigate/click/type/… Computer_* stays separately gated.
 */
exports.BROWSER_TOOLS = new Set([
    'browser_navigate',
    'browser_snapshot',
    'browser_click',
    'browser_type',
    'browser_screenshot',
    'browser_hover',
    'browser_key',
    'browser_mouse',
    'browser_tabs',
]);
/** Family key stored in autoApprove / sessionAllowed for all BROWSER_TOOLS. */
exports.BROWSER_FAMILY = 'browser';
class ApprovalPolicy {
    context;
    sessionAllowed = new Set();
    sessionAllowAllEdits = false;
    sessionAllowAllBrowser = false;
    constructor(context) {
        this.context = context;
    }
    globalAllowAllEnabled() {
        if ((0, agentPrefs_1.readAiPref)('allowAll', false) === true)
            return true;
        if ((0, agentPrefs_1.readAiPref)('separateFreedom', false) === true)
            return false;
        if ((0, agentPrefs_1.readAiPref)('fullAgentFreedom', false) === true)
            return true;
        return false;
    }
    alwaysAllowed() {
        const fromConfig = (0, agentPrefs_1.readAiPref)('autoApprove', []) ?? [];
        return new Set(fromConfig.map(normalizeTool));
    }
    /** Setting or persisted "always allow all file edits". */
    autoApproveEditsEnabled() {
        if ((0, agentPrefs_1.readAiPref)('autoApproveEdits', false) === true) {
            return true;
        }
        return false;
    }
    /** Setting or family key `browser` in autoApprove. */
    autoApproveBrowserEnabled() {
        if ((0, agentPrefs_1.readAiPref)('autoApproveBrowser', true) !== false) {
            return true;
        }
        const always = this.alwaysAllowed();
        if (always.has(exports.BROWSER_FAMILY))
            return true;
        for (const t of exports.BROWSER_TOOLS) {
            if (always.has(t))
                return true;
        }
        return false;
    }
    isBrowserTool(tool) {
        const key = normalizeTool(tool);
        return key === exports.BROWSER_FAMILY || exports.BROWSER_TOOLS.has(key) || key.startsWith('browser_');
    }
    isAutoApproved(tool) {
        if (this.globalAllowAllEnabled()) {
            return true;
        }
        const key = normalizeTool(tool);
        if (exports.EDIT_TOOLS.has(key) && (this.sessionAllowAllEdits || this.autoApproveEditsEnabled())) {
            return true;
        }
        if (this.isBrowserTool(key) && (this.sessionAllowAllBrowser || this.autoApproveBrowserEnabled())) {
            return true;
        }
        return this.sessionAllowed.has(key) || this.alwaysAllowed().has(key);
    }
    async remember(tool, scope) {
        const key = normalizeTool(tool);
        if (scope === 'once') {
            return;
        }
        if (this.isBrowserTool(key)) {
            await this.allowAllBrowser(scope === 'always' ? 'always' : 'session');
            return;
        }
        if (scope === 'session') {
            this.sessionAllowed.add(key);
            return;
        }
        this.sessionAllowed.add(key);
        const current = (0, agentPrefs_1.readAiPref)('autoApprove', []) ?? [];
        if (!current.map(normalizeTool).includes(key)) {
            await (0, agentPrefs_1.writeAiPrefs)({ autoApprove: [...current, key] });
        }
    }
    async setGlobalAllowAll(enabled) {
        await (0, agentPrefs_1.writeAiPrefs)({ allowAll: enabled });
        if (enabled) {
            await this.allowAutoSession();
        }
        else {
            this.clearSession();
        }
    }
    /** Cursor-like: allow all file edits for session or forever. */
    async allowAllEdits(scope) {
        this.sessionAllowAllEdits = true;
        for (const t of exports.EDIT_TOOLS) {
            this.sessionAllowed.add(t);
        }
        if (scope === 'always') {
            await (0, agentPrefs_1.writeAiPrefs)({
                autoApproveEdits: true,
                autoApprove: Array.from(new Set([...this.alwaysAllowed(), ...exports.EDIT_TOOLS])),
            });
        }
    }
    /** Cursor-like: allow the whole in-IDE browser family for session or forever. */
    async allowAllBrowser(scope) {
        this.sessionAllowAllBrowser = true;
        this.sessionAllowed.add(exports.BROWSER_FAMILY);
        for (const t of exports.BROWSER_TOOLS) {
            this.sessionAllowed.add(t);
        }
        if (scope === 'always') {
            await (0, agentPrefs_1.writeAiPrefs)({
                autoApproveBrowser: true,
                autoApprove: Array.from(new Set([...this.alwaysAllowed(), exports.BROWSER_FAMILY, ...exports.BROWSER_TOOLS])),
            });
        }
    }
    /** Session grant for edits, shell and browser. Allow all (`codeforge.ai.allowAll`) covers every tool, including the desktop. */
    async allowAutoSession() {
        await this.allowAllEdits('session');
        await this.allowAllBrowser('session');
        this.sessionAllowed.add('shell');
    }
    clearSession() {
        this.sessionAllowed.clear();
        this.sessionAllowAllEdits = false;
        this.sessionAllowAllBrowser = false;
    }
    /** Composer permission chip level (does not replace Ask mode). */
    getPermissionLevel(_mode) {
        if (this.globalAllowAllEnabled())
            return 'allowAll';
        const preview = (0, agentPrefs_1.readAiPref)('previewEdits', false) === true;
        if (preview)
            return 'assisted';
        return 'default';
    }
    /**
     * Apply permission chip. Returns the agent mode to keep (always agent for
     * Default/Assisted/Allow all — Auto is no longer a mode).
     */
    async applyPermissionLevel(level) {
        if (level === 'allowAll') {
            await (0, agentPrefs_1.writeAiPrefs)({ allowAll: true, previewEdits: false });
            await this.allowAutoSession();
            return 'agent';
        }
        await (0, agentPrefs_1.writeAiPrefs)({ allowAll: false });
        this.clearSession();
        if (level === 'assisted') {
            await (0, agentPrefs_1.writeAiPrefs)({ previewEdits: true });
        }
        else {
            await (0, agentPrefs_1.writeAiPrefs)({ previewEdits: false });
        }
        return 'agent';
    }
    cyclePermissionLevel(current) {
        if (current === 'default')
            return 'assisted';
        if (current === 'assisted')
            return 'allowAll';
        return 'default';
    }
    async revokeAlways(tool) {
        const key = normalizeTool(tool);
        this.sessionAllowed.delete(key);
        const next = Array.from(this.alwaysAllowed()).filter(t => t !== key);
        await (0, agentPrefs_1.writeAiPrefs)({ autoApprove: next });
    }
    async revokeAllEditsAlways() {
        this.sessionAllowAllEdits = false;
        await (0, agentPrefs_1.writeAiPrefs)({ autoApproveEdits: false });
        for (const t of exports.EDIT_TOOLS) {
            await this.revokeAlways(t);
        }
    }
    async revokeAllBrowserAlways() {
        this.sessionAllowAllBrowser = false;
        await (0, agentPrefs_1.writeAiPrefs)({ autoApproveBrowser: false });
        await this.revokeAlways(exports.BROWSER_FAMILY);
        for (const t of exports.BROWSER_TOOLS) {
            await this.revokeAlways(t);
        }
    }
    async revokeAllPermissions() {
        await (0, agentPrefs_1.writeAiPrefs)({ allowAll: false });
        await this.revokeAllEditsAlways();
        await this.revokeAllBrowserAlways();
        this.clearSession();
        await (0, agentPrefs_1.writeAiPrefs)({ autoApprove: [] });
    }
    /** Move legacy globalState approval lists into workspace settings once. */
    async migrateLegacyGlobalState() {
        if (this.context.globalState.get(MIGRATED_KEY))
            return;
        const fromState = this.context.globalState.get(GLOBAL_KEY) ?? [];
        const editsAlways = this.context.globalState.get(EDITS_ALWAYS_KEY) === true;
        const current = (0, agentPrefs_1.readAiPref)('autoApprove', []) ?? [];
        const merged = Array.from(new Set([...current, ...fromState].map(normalizeTool)));
        if (merged.length) {
            await (0, agentPrefs_1.writeAiPrefs)({ autoApprove: merged });
        }
        if (editsAlways) {
            await (0, agentPrefs_1.writeAiPrefs)({ autoApproveEdits: true });
        }
        await this.context.globalState.update(GLOBAL_KEY, undefined);
        await this.context.globalState.update(EDITS_ALWAYS_KEY, undefined);
        await this.context.globalState.update(MIGRATED_KEY, true);
    }
}
exports.ApprovalPolicy = ApprovalPolicy;
function normalizeTool(tool) {
    return tool.trim().toLowerCase();
}
const policySlots = new Map();
const policyFallback = { value: undefined };
function initApprovalPolicy(context) {
    const next = (0, sessionContext_1.sessionBound)(policySlots, policyFallback, () => new ApprovalPolicy(context), true);
    void next.migrateLegacyGlobalState();
    return next;
}
function getApprovalPolicy() {
    const shared = (0, sessionContext_1.sessionBoundGet)(policySlots, policyFallback.value);
    if (!shared) {
        throw new Error('ApprovalPolicy not initialized');
    }
    return shared;
}
//# sourceMappingURL=approvalPolicy.js.map