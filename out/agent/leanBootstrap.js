"use strict";
/**
 * Lean first-call context — env + status one-liner + open file (OpenCode-style).
 * Full CONTEXT PACKET is assembled later when the run needs it.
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
exports.buildLeanContextPacket = buildLeanContextPacket;
const vscode = __importStar(require("vscode"));
const clip_1 = require("./clip");
const projectStatus_1 = require("./projectStatus");
const workspaceIndex_1 = require("../intelligence/workspaceIndex");
/** Short environment + handoff block for the first LLM round. */
async function buildLeanContextPacket(opts) {
    const root = opts.workspaceRoot?.trim() || '(none — ask user to open a folder)';
    const editor = vscode.window.activeTextEditor;
    const openRel = editor
        ? vscode.workspace.asRelativePath(editor.document.uri)
        : '(none)';
    let statusLine = 'Status: (none yet — prefer update_status when wrapping up)';
    try {
        const file = await (0, projectStatus_1.loadProjectStatus)(opts.workspaceRoot);
        if (file?.current) {
            const c = file.current;
            const sameSession = Boolean(opts.sessionId && c.sessionId && opts.sessionId === c.sessionId);
            if (!opts.statusQuestion && !sameSession) {
                statusLine =
                    'Status: handoff from a previous session. The current request is only the new user message.';
            }
            else {
                const bits = [
                    c.objective ? `objective=${(0, clip_1.clipData)(c.objective, 120)}` : '',
                    c.stoppedAt ? `stoppedAt=${(0, clip_1.clipData)(c.stoppedAt, 160)}` : '',
                    c.next ? `next=${(0, clip_1.clipData)(c.next, 120)}` : '',
                ].filter(Boolean);
                if (bits.length) {
                    statusLine = `Status: ${bits.join(' · ')}`;
                }
            }
        }
    }
    catch {
        /* ignore */
    }
    // The first model call does not wait for the index: the scan runs in the background and the
    // packet reports what is indexed when the turn starts.
    const indexed = (0, workspaceIndex_1.getIndexedCount)();
    void (0, workspaceIndex_1.ensureWorkspaceIndex)().catch(() => undefined);
    const retrieveMode = (0, workspaceIndex_1.hasSemanticEmbeddings)()
        ? 'hybrid lexical+semantic'
        : 'lexical-only (embeddings not ready)';
    const nodeMajor = Number(process.versions.node.split('.')[0]) || 0;
    const nodeNote = nodeMajor > 0 && nodeMajor !== 20 && nodeMajor < 22
        ? `- Node: v${process.versions.node} (project engines prefer 20 or >=22)`
        : `- Node: v${process.versions.node}`;
    const markdown = [
        '## CONTEXT',
        `- Workspace: ${root}`,
        `- Platform: Windows (${process.platform})`,
        opts.model ? `- Model: ${opts.model}` : '',
        `- Date: ${new Date().toISOString().slice(0, 10)}`,
        `- Open file: ${openRel}`,
        `- Index: ${indexed} paths; retrieve is ${retrieveMode}`,
        nodeNote,
        `- ${statusLine}`,
        'Use retrieve/search/read for repo context. Call skill for playbooks. Prefer update_status when wrapping up.',
    ]
        .filter(Boolean)
        .join('\n');
    return {
        markdown,
        badge: { indexed, inContext: 0 },
    };
}
//# sourceMappingURL=leanBootstrap.js.map