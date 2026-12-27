"use strict";
/**
 * Tells the model where durable memory lives, and what the editor has open
 * on this turn. Folder list goes in the system prompt. Open files go on the
 * user message so the cached system prefix stays stable.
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
exports.terminalsDir = terminalsDir;
exports.mcpDescriptorsDir = mcpDescriptorsDir;
exports.formatMcpHint = formatMcpHint;
exports.formatEnvironmentForPrompt = formatEnvironmentForPrompt;
exports.formatEditorTurnContext = formatEditorTurnContext;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const toolOutputSpill_1 = require("./toolOutputSpill");
const transcriptLog_1 = require("./transcriptLog");
const paths_2 = require("../storage/paths");
async function exists(p) {
    try {
        await fs.access(p);
        return true;
    }
    catch {
        return false;
    }
}
function terminalsDir(workspaceRoot) {
    return path.join((0, transcriptLog_1.projectStoreDir)(workspaceRoot), 'terminals');
}
function mcpDescriptorsDir() {
    return path.join((0, paths_2.homeRoot)(), 'ai', 'mcps');
}
/** System-prompt line for the connected MCP catalog. Empty catalog still returns a stop rule. */
function formatMcpHint(tools, schemaDir = mcpDescriptorsDir()) {
    if (!tools.length) {
        return 'MCP: no servers connected. Do not read mcp.json. Do not write a client or spawn node or npx. Tell the user to open CodeForge Settings, MCP, press Import from mcp.json or add a server, then press Refresh MCP servers.';
    }
    const counts = new Map();
    for (const tool of tools) {
        counts.set(tool.serverName, (counts.get(tool.serverName) ?? 0) + 1);
    }
    const lines = [...counts.entries()].map(([server, count]) => `${server}: ${count} tool(s)`);
    return [
        'MCP: call mcp_call with the full name server__tool.',
        ...lines,
        `Tool names are listed in ${schemaDir}/<server>/SERVER.md. Read that file to choose a tool.`,
        'Read a tool JSON schema only when mcp_call rejects the arguments.',
        'Do not read mcp.json. Do not spawn a server.',
    ].join('\n');
}
/** System block. Lists only folders that exist on disk. */
async function formatEnvironmentForPrompt(workspaceRoot, sessionId) {
    if (!workspaceRoot)
        return '';
    const lines = [];
    const push = async (folder, how) => {
        if (await exists(folder))
            lines.push(`- ${folder}\n  ${how}`);
    };
    await push(terminalsDir(workspaceRoot), 'Terminal snapshots. The first lines are pid, cwd, command and exit code. Read one file when you need the output.');
    await push(mcpDescriptorsDir(), 'MCP tool schemas. Read SERVER.md in this folder to choose a tool name. Read a tool JSON file only when mcp_call rejects the arguments. Do not read mcp.json.');
    await push((0, toolOutputSpill_1.toolOutputDir)(workspaceRoot), 'Full tool output that was clipped in the chat. Read the file named in the tool result.');
    const memory = (0, paths_1.projectMemoryDir)(workspaceRoot);
    await push(path.join(memory, 'wiki.json'), 'Project wiki: stable facts the model has written.');
    await push(path.join(memory, 'notepad.json'), 'Notepad notes.');
    await push(path.join(memory, 'lessons.json'), 'Lessons learned from shell failures and successes.');
    if (!lines.length)
        return '';
    const current = sessionId ? `\nCurrent session id: ${sessionId}` : '';
    return [
        '## Workspace memory',
        'These folders already exist. They are not the user\'s request. Read a file when a tool result names it or the user asks for that note.',
        ...lines,
    ].join('\n') + current;
}
/** Appended to the current user message. Empty when the editor sent nothing. */
function formatEditorTurnContext(ctx) {
    if (!ctx)
        return '';
    const open = (ctx.openFiles ?? []).filter(Boolean).slice(0, 20);
    const recent = (ctx.recentFiles ?? []).filter(f => f && !open.includes(f)).slice(0, 10);
    const lines = [];
    if (ctx.activeFile)
        lines.push(`Active file: ${ctx.activeFile}`);
    if (ctx.selection?.trim())
        lines.push(`Selection:\n${ctx.selection.trim().slice(0, 1500)}`);
    if (open.length)
        lines.push(`Open files:\n${open.map(f => `- ${f}`).join('\n')}`);
    if (recent.length)
        lines.push(`Recently viewed:\n${recent.map(f => `- ${f}`).join('\n')}`);
    if (!lines.length)
        return '';
    return `\n\n### Editor\n${lines.join('\n')}`;
}
//# sourceMappingURL=environmentContext.js.map