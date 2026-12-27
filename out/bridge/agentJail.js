"use strict";
/**
 * Hard filesystem limit for an agent whose workspace is a tenant folder.
 * Allow-all and outside-workspace settings do not open paths outside this root.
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
exports.setAgentRoot = setAgentRoot;
exports.getAgentRootOverride = getAgentRootOverride;
exports.resolveAgentAbsolute = resolveAgentAbsolute;
exports.isInsideAgentJail = isInsideAgentJail;
exports.mcpDescriptorsRoot = mcpDescriptorsRoot;
exports.isReadableAgentPath = isReadableAgentPath;
exports.assertInsideAgentJail = assertInsideAgentJail;
exports.assertReadableAgentPath = assertReadableAgentPath;
exports.shellJailRefusal = shellJailRefusal;
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const sessionContext_1 = require("../storage/sessionContext");
const scratchDir_1 = require("./scratchDir");
const shellPrep_1 = require("./shellPrep");
let agentRoot;
function setAgentRoot(root) {
    const next = root?.trim() ? path.resolve(root.trim()) : undefined;
    const session = (0, sessionContext_1.getSessionContext)();
    if (session)
        session.agentRoot = next;
    else
        agentRoot = next;
}
function getAgentRootOverride() {
    return (0, sessionContext_1.getSessionContext)()?.agentRoot ?? agentRoot;
}
function resolveAgentAbsolute(jailRoot, filePath) {
    const raw = String(filePath || '').trim() || '.';
    return path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(jailRoot, raw);
}
function isInsideAgentJail(jailRoot, absPath) {
    if ((0, shellPrep_1.isPathInsideWorkspace)(jailRoot, absPath))
        return true;
    return (0, scratchDir_1.isInsideScratch)(absPath);
}
/** MCP SERVER.md and tool JSON live under the CodeForge home, outside the tenant. Reads are allowed. */
function mcpDescriptorsRoot() {
    return path.resolve((0, paths_1.homeRoot)(), 'ai', 'mcps');
}
function isReadableAgentPath(jailRoot, absPath) {
    if (isInsideAgentJail(jailRoot, absPath))
        return true;
    return (0, shellPrep_1.isPathInsideWorkspace)(mcpDescriptorsRoot(), absPath);
}
function assertInsideAgentJail(jailRoot, filePath) {
    if (!jailRoot)
        return;
    const abs = resolveAgentAbsolute(jailRoot, filePath);
    if (isInsideAgentJail(jailRoot, abs))
        return;
    throw new Error(`Denied: ${filePath} is outside the tenant folder ${jailRoot}. The agent can only use that folder.`);
}
function assertReadableAgentPath(jailRoot, filePath) {
    if (!jailRoot)
        return;
    const abs = resolveAgentAbsolute(jailRoot, filePath);
    if (isReadableAgentPath(jailRoot, abs))
        return;
    throw new Error(`Denied: ${filePath} is outside the tenant folder ${jailRoot}. The agent can only use that folder.`);
}
/** Refuse a shell command that names a parent escape or an absolute path outside the jail. */
function shellJailRefusal(command, jailRoot) {
    if (!jailRoot)
        return undefined;
    const text = String(command || '');
    if (/(?:^|[\s"'=])\.\.(?:[\\/]|$)/.test(text) || /(?:^|[\s"'=])\.\.$/.test(text)) {
        return `Not run: the command leaves the tenant folder ${jailRoot}.`;
    }
    const allowed = (process.env.MSF_AGENT_SHELL_ALLOW ?? '')
        .split(path.delimiter)
        .map(p => p.trim())
        .filter(Boolean)
        .map(p => path.resolve(p));
    const paths = text.match(/(?:[A-Za-z]:[\\/][^\s"']+|\\\\[^\s"']+)/g) ?? [];
    for (const raw of paths) {
        const abs = path.resolve(raw);
        if (allowed.some(a => a.toLowerCase() === abs.toLowerCase()))
            continue;
        if (!isInsideAgentJail(jailRoot, abs)) {
            return `Not run: ${raw} is outside the tenant folder ${jailRoot}.`;
        }
    }
    return undefined;
}
//# sourceMappingURL=agentJail.js.map