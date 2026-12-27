"use strict";
/**
 * Gate write/edit/delete/rename/apply_patch targets outside the workspace folder.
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
exports.isWriteTool = isWriteTool;
exports.resolveWorkspaceAbsolute = resolveWorkspaceAbsolute;
exports.pathsOutsideWorkspace = pathsOutsideWorkspace;
exports.readOutsideWorkspaceMode = readOutsideWorkspaceMode;
exports.allowAllApprovalsEnabled = allowAllApprovalsEnabled;
exports.assertWorkspaceWriteAllowed = assertWorkspaceWriteAllowed;
const path = __importStar(require("path"));
const vscode = __importStar(require("vscode"));
const agentPrefs_1 = require("../settings/agentPrefs");
const scratchDir_1 = require("./scratchDir");
const shellPrep_1 = require("./shellPrep");
const WRITE_TOOLS = new Set(['write', 'edit', 'apply_patch', 'delete', 'rename']);
function isWriteTool(name) {
    return WRITE_TOOLS.has(name.trim().toLowerCase());
}
function resolveWorkspaceAbsolute(workspaceRoot, filePath) {
    const p = String(filePath || '').trim();
    if (!p)
        return '';
    if (path.isAbsolute(p))
        return path.resolve(p);
    if (!workspaceRoot)
        return path.resolve(p);
    return path.resolve(workspaceRoot, p);
}
function pathsOutsideWorkspace(workspaceRoot, paths) {
    if (!workspaceRoot)
        return [];
    const out = [];
    for (const p of paths) {
        const abs = resolveWorkspaceAbsolute(workspaceRoot, p);
        if (!abs)
            continue;
        if (!(0, shellPrep_1.isPathInsideWorkspace)(workspaceRoot, abs) && !(0, scratchDir_1.isInsideScratch)(abs)) {
            out.push(p);
        }
    }
    return out;
}
function readOutsideWorkspaceMode() {
    const raw = (0, agentPrefs_1.readAiPref)('outsideWorkspaceWrites', 'ask');
    return raw === 'allow' || raw === 'deny' ? raw : 'ask';
}
function allowAllApprovalsEnabled() {
    if ((0, agentPrefs_1.readAiPref)('allowAll', false) === true)
        return true;
    if ((0, agentPrefs_1.readAiPref)('separateFreedom', false) !== true && (0, agentPrefs_1.readAiPref)('fullAgentFreedom', false) === true)
        return true;
    return false;
}
async function assertWorkspaceWriteAllowed(tool, paths, workspaceRoot) {
    if (!isWriteTool(tool))
        return;
    const outside = pathsOutsideWorkspace(workspaceRoot, paths);
    if (!outside.length)
        return;
    if (allowAllApprovalsEnabled()) {
        return;
    }
    const mode = readOutsideWorkspaceMode();
    if (mode === 'allow')
        return;
    if (mode === 'deny') {
        throw new Error(`Outside workspace writes are denied (${outside.join(', ')}). Change codeforge.ai.outsideWorkspaceWrites or use paths under the workspace root.`);
    }
    const picked = await vscode.window.showWarningMessage(`Allow ${tool} outside the workspace?\n${outside.join('\n')}`, { modal: true }, 'Allow once', 'Deny');
    if (picked !== 'Allow once') {
        throw new Error(`Denied: ${tool} outside workspace (${outside.join(', ')})`);
    }
}
//# sourceMappingURL=workspaceWriteGate.js.map