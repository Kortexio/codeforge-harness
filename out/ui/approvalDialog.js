"use strict";
/**
 * CodeForge AI - Approval Dialog
 *
 * Cursor-like HITL: Accept once, Allow all file edits / browser (session/always), Deny.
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
exports.ApprovalDialog = void 0;
exports.setUnattendedApprovals = setUnattendedApprovals;
exports.isApprovalDialogOpen = isApprovalDialogOpen;
exports.setApprovalDialogOpenForTests = setApprovalDialogOpenForTests;
const vscode = __importStar(require("vscode"));
const approvalPolicy_1 = require("../policy/approvalPolicy");
const assistedApproval_1 = require("../policy/assistedApproval");
const sessionContext_1 = require("../storage/sessionContext");
let approvalDialogDepth = 0;
/** Worker runs have no window. Anything the stored policy does not already allow is denied. */
let unattendedApprovals = false;
function setUnattendedApprovals(on) {
    const session = (0, sessionContext_1.getSessionContext)();
    if (session)
        session.unattended = on;
    else
        unattendedApprovals = on;
}
function unattendedNow() {
    const session = (0, sessionContext_1.getSessionContext)();
    if (session && session.unattended !== undefined)
        return session.unattended;
    return unattendedApprovals;
}
function isApprovalDialogOpen() {
    return approvalDialogDepth > 0;
}
/** Test hook. */
function setApprovalDialogOpenForTests(open) {
    approvalDialogDepth = open ? 1 : 0;
}
class ApprovalDialog {
    static async show(request) {
        const policy = (0, approvalPolicy_1.getApprovalPolicy)();
        if (policy.isAutoApproved(request.tool)) {
            return { approved: true, scope: 'once' };
        }
        if (policy.getPermissionLevel() === 'assisted' &&
            (0, assistedApproval_1.assistedDecision)(request.tool, request.arguments, request.workspaceRoot) === 'allow') {
            return { approved: true, scope: 'once' };
        }
        const hostApproval = (await Promise.resolve().then(() => __importStar(require('../sdk/hostHooks')))).getHostHooks().onApproval;
        if (hostApproval) {
            const decided = await hostApproval(request);
            return { approved: decided.approved === true, scope: decided.scope ?? 'once' };
        }
        if (unattendedNow()) {
            return { approved: false, scope: 'once' };
        }
        const approvalDir = process.env.CODEFORGE_APPROVAL_DIR;
        if (approvalDir) {
            return waitForExternalApproval(approvalDir, request);
        }
        approvalDialogDepth += 1;
        try {
            const titled = request.sessionTitle
                ? { ...request, reason: `Session "${request.sessionTitle}": ${request.reason}` }
                : request;
            const toolKey = request.tool.toLowerCase();
            if (approvalPolicy_1.EDIT_TOOLS.has(toolKey)) {
                return await ApprovalDialog.showForEdits(titled);
            }
            if ((0, approvalPolicy_1.getApprovalPolicy)().isBrowserTool(toolKey)) {
                return await ApprovalDialog.showForBrowser(titled);
            }
            return await ApprovalDialog.showGeneric(titled);
        }
        finally {
            approvalDialogDepth = Math.max(0, approvalDialogDepth - 1);
        }
    }
    /** Cursor-style prompts for write / rename / delete. */
    static async showForEdits(request) {
        const policy = (0, approvalPolicy_1.getApprovalPolicy)();
        const path = String(request.arguments.path ?? request.arguments.oldPath ?? request.arguments.newPath ?? '');
        const preview = typeof request.arguments.contentPreview === 'string'
            ? String(request.arguments.contentPreview).slice(0, 200)
            : '';
        const message = [
            request.reason,
            path ? `File: ${path}` : `Tool: ${request.tool}`,
            preview ? `\nPreview:\n${preview}` : '',
            '',
            'Allow this change? You can also allow all file edits so we will not ask again.',
        ]
            .filter(Boolean)
            .join('\n');
        const accept = { title: 'Accept' };
        const allowSession = { title: 'Allow All Edits (Session)' };
        const allowAlways = { title: 'Allow All Edits (Always)' };
        const allowAll = { title: 'Allow All' };
        const deny = { title: 'Reject', isCloseAffordance: true };
        const result = await vscode.window.showInformationMessage(message, { modal: true }, accept, allowSession, allowAlways, allowAll, deny);
        if (!result || result === deny || result.title === 'Reject') {
            return { approved: false, scope: 'once' };
        }
        if (result === allowAll || result.title === 'Allow All') {
            await policy.setGlobalAllowAll(true);
            void vscode.window.setStatusBarMessage('CodeForge: Allow all tools enabled', 4000);
            return { approved: true, scope: 'always' };
        }
        if (result === allowAlways || result.title === 'Allow All Edits (Always)') {
            await policy.allowAllEdits('always');
            void vscode.window.setStatusBarMessage('CodeForge: all file edits allowed (always)', 4000);
            return { approved: true, scope: 'edits-always' };
        }
        if (result === allowSession || result.title === 'Allow All Edits (Session)') {
            await policy.allowAllEdits('session');
            void vscode.window.setStatusBarMessage('CodeForge: all file edits allowed (this session)', 4000);
            return { approved: true, scope: 'edits-session' };
        }
        return { approved: true, scope: 'once' };
    }
    /** Cursor-style prompts for in-IDE browser_* tools (one grant covers the family). */
    static async showForBrowser(request) {
        const policy = (0, approvalPolicy_1.getApprovalPolicy)();
        const url = typeof request.arguments.url === 'string' ? request.arguments.url : '';
        const message = [
            request.reason,
            `Tool: ${request.tool}`,
            url ? `URL: ${url}` : '',
            '',
            'Allow the CodeForge browser (Playwright)? One grant covers navigate, click, type, and related browser tools. Desktop computer_* stays separate.',
        ]
            .filter(Boolean)
            .join('\n');
        const accept = { title: 'Accept' };
        const allowSession = { title: 'Allow Browser (Session)' };
        const allowAlways = { title: 'Allow Browser (Always)' };
        const allowAll = { title: 'Allow All' };
        const deny = { title: 'Reject', isCloseAffordance: true };
        const result = await vscode.window.showInformationMessage(message, { modal: true }, accept, allowSession, allowAlways, allowAll, deny);
        if (!result || result === deny || result.title === 'Reject') {
            return { approved: false, scope: 'once' };
        }
        if (result === allowAll || result.title === 'Allow All') {
            await policy.setGlobalAllowAll(true);
            void vscode.window.setStatusBarMessage('CodeForge: Allow all tools enabled', 4000);
            return { approved: true, scope: 'always' };
        }
        if (result === allowAlways || result.title === 'Allow Browser (Always)') {
            await policy.allowAllBrowser('always');
            void vscode.window.setStatusBarMessage('CodeForge: browser tools allowed (always)', 4000);
            return { approved: true, scope: 'browser-always' };
        }
        if (result === allowSession || result.title === 'Allow Browser (Session)') {
            await policy.allowAllBrowser('session');
            void vscode.window.setStatusBarMessage('CodeForge: browser tools allowed (this session)', 4000);
            return { approved: true, scope: 'browser-session' };
        }
        return { approved: true, scope: 'once' };
    }
    static async showGeneric(request) {
        const policy = (0, approvalPolicy_1.getApprovalPolicy)();
        const riskEmoji = {
            low: '🟢',
            medium: '🟡',
            high: '🟠',
            critical: '🔴',
        };
        const message = `${riskEmoji[request.risk]} ${request.reason}\n\nTool: ${request.tool}\nArguments: ${JSON.stringify(request.arguments, null, 2)}`;
        const allowOnce = { title: 'Allow Once' };
        const allowSession = { title: 'Allow for Session' };
        const allowAlways = { title: 'Always Allow' };
        const allowAll = { title: 'Allow All' };
        const deny = { title: 'Deny', isCloseAffordance: true };
        const result = await vscode.window.showWarningMessage(message, { modal: true }, allowOnce, allowSession, allowAlways, allowAll, deny);
        if (!result || result === deny || result.title === 'Deny') {
            return { approved: false, scope: 'once' };
        }
        if (result === allowAll || result.title === 'Allow All') {
            await policy.setGlobalAllowAll(true);
            void vscode.window.setStatusBarMessage('CodeForge: Allow all tools enabled', 4000);
            return { approved: true, scope: 'always' };
        }
        let scope = 'once';
        if (result === allowSession || result.title === 'Allow for Session') {
            scope = 'session';
        }
        else if (result === allowAlways || result.title === 'Always Allow') {
            scope = 'always';
        }
        if (scope !== 'once') {
            await policy.remember(request.tool, scope);
            const label = scope === 'always' ? 'Always' : 'This session';
            void vscode.window.setStatusBarMessage(`CodeForge: ${request.tool} allowed (${label})`, 4000);
        }
        return { approved: true, scope };
    }
    static async showQuick(request) {
        const result = await ApprovalDialog.show(request);
        return result.approved;
    }
}
exports.ApprovalDialog = ApprovalDialog;
async function waitForExternalApproval(approvalDir, request) {
    const fs = await Promise.resolve().then(() => __importStar(require('fs/promises')));
    const path = await Promise.resolve().then(() => __importStar(require('path')));
    const crypto = await Promise.resolve().then(() => __importStar(require('crypto')));
    await fs.mkdir(approvalDir, { recursive: true });
    const id = crypto.randomUUID();
    const requestPath = path.join(approvalDir, `${id}.request.json`);
    const decisionPath = path.join(approvalDir, `${id}.decision.json`);
    await fs.writeFile(requestPath, JSON.stringify({
        id,
        tool: request.tool,
        arguments: request.arguments,
        risk: request.risk,
        reason: request.reason,
    }));
    const deadline = Date.now() + Number(process.env.CODEFORGE_APPROVAL_WAIT_MS || '20000');
    while (Date.now() < deadline) {
        try {
            const raw = await fs.readFile(decisionPath, 'utf8');
            const decision = JSON.parse(raw);
            return { approved: decision.approved === true, scope: decision.scope ?? 'once' };
        }
        catch {
            await new Promise(resolve => setTimeout(resolve, 250));
        }
    }
    return { approved: false, scope: 'once' };
}
//# sourceMappingURL=approvalDialog.js.map