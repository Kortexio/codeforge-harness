"use strict";
/**
 * Deterministic assisted approval. No LLM classifier.
 * Deny/sandbox run before these rules.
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
exports.isOutsideWorkspace = isOutsideWorkspace;
exports.isManifestTestCommand = isManifestTestCommand;
exports.isPublishOrPush = isPublishOrPush;
exports.assistedDecision = assistedDecision;
const path = __importStar(require("path"));
const READ_TOOLS = new Set([
    'read',
    'open',
    'list',
    'search',
    'retrieve',
    'symbols',
    'definition',
    'references',
    'outline',
    'diagnostics',
]);
const WORKSPACE_EDIT_TOOLS = new Set(['edit', 'write', 'apply_patch', 'rename']);
const TEST_COMMAND = /^(?:npm(?:\.cmd)?\s+test\b|npm(?:\.cmd)?\s+run\s+test\b|node\s+--test\b|dotnet\s+test\b|pytest\b|python(?:3)?\s+-m\s+pytest\b|cargo\s+test\b|go\s+test\b|mvn\s+test\b|gradlew?(?:\.bat)?\s+test\b)/i;
function pathsOf(tool, args) {
    const out = [];
    for (const key of ['path', 'oldPath', 'newPath']) {
        if (typeof args[key] === 'string' && args[key])
            out.push(String(args[key]));
    }
    if (tool === 'apply_patch' && typeof args.patch === 'string') {
        for (const m of String(args.patch).matchAll(/^\*\*\* (?:Update|Add|Delete) File:\s+(.+)$/gm)) {
            out.push(m[1].trim());
        }
    }
    return out;
}
function isOutsideWorkspace(workspaceRoot, relOrAbs) {
    if (!workspaceRoot || !relOrAbs)
        return false;
    const abs = path.isAbsolute(relOrAbs) ? path.resolve(relOrAbs) : path.resolve(workspaceRoot, relOrAbs);
    const root = path.resolve(workspaceRoot);
    const rel = path.relative(root, abs);
    return rel.startsWith('..') || path.isAbsolute(rel);
}
function isManifestTestCommand(command) {
    return TEST_COMMAND.test(command.trim());
}
function isPublishOrPush(command) {
    const c = command.trim();
    return /\bgit\s+push\b/i.test(c) || /\b(?:npm|pnpm|yarn)\s+publish\b/i.test(c) || /\bdotnet\s+nuget\s+push\b/i.test(c);
}
function assistedDecision(tool, args, workspaceRoot) {
    const name = tool.trim().toLowerCase();
    if (READ_TOOLS.has(name))
        return 'allow';
    if (WORKSPACE_EDIT_TOOLS.has(name)) {
        const outside = pathsOf(name, args).some(p => isOutsideWorkspace(workspaceRoot, p));
        return outside ? 'hitl' : 'allow';
    }
    if (name === 'delete') {
        const target = String(args.path ?? '');
        if (isOutsideWorkspace(workspaceRoot, target))
            return 'hitl';
        return 'hitl';
    }
    if (name === 'shell' || name === 'dotnet') {
        const command = String(args.command ?? args.arguments ?? '');
        if (isPublishOrPush(command))
            return 'hitl';
        if (isManifestTestCommand(command))
            return 'allow';
        return 'hitl';
    }
    return 'hitl';
}
//# sourceMappingURL=assistedApproval.js.map