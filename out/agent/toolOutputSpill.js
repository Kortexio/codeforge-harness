"use strict";
/**
 * Spill clipped tool output to `.CodeForge/tool-output/` so the model can
 * read the full path later instead of re-running the command.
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
exports.CLIP_SLACK_CHARS = exports.TOOL_OUTPUT_DIR_REL = void 0;
exports.toolOutputDir = toolOutputDir;
exports.spillToolOutput = spillToolOutput;
exports.cleanupToolOutputSpill = cleanupToolOutputSpill;
exports.clipWithSpill = clipWithSpill;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const crypto_1 = require("crypto");
exports.TOOL_OUTPUT_DIR_REL = '.CodeForge/tool-output';
/**
 * A tail at or below this stays in the tool result. Spilling a few hundred
 * characters is what sends a weak model back to re-read the same file.
 */
exports.CLIP_SLACK_CHARS = 1500;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
function toolOutputDir(workspaceRoot) {
    return path.join(workspaceRoot, '.CodeForge', 'tool-output');
}
async function ensureDir(workspaceRoot) {
    const dir = toolOutputDir(workspaceRoot);
    await fs.mkdir(dir, { recursive: true });
    const gitignore = path.join(dir, '.gitignore');
    try {
        await fs.access(gitignore);
    }
    catch {
        await fs.writeFile(gitignore, '*\n!.gitignore\n', 'utf8');
    }
    return dir;
}
async function spillToolOutput(workspaceRoot, fullText, opts) {
    if (!workspaceRoot || !fullText)
        return undefined;
    try {
        const dir = await ensureDir(workspaceRoot);
        const id = (0, crypto_1.randomBytes)(6).toString('hex');
        const name = `tool_${opts?.toolName ? opts.toolName.replace(/[^\w.-]+/g, '_') + '_' : ''}${id}.txt`;
        const abs = path.join(dir, name);
        await fs.writeFile(abs, fullText, 'utf8');
        const rel = path.join('.CodeForge', 'tool-output', name).replace(/\\/g, '/');
        return rel;
    }
    catch {
        return undefined;
    }
}
/** Delete spill files older than 7 days (best-effort). */
async function cleanupToolOutputSpill(workspaceRoot) {
    if (!workspaceRoot)
        return 0;
    const dir = toolOutputDir(workspaceRoot);
    let removed = 0;
    try {
        const entries = await fs.readdir(dir);
        const now = Date.now();
        for (const entry of entries) {
            if (entry === '.gitignore')
                continue;
            const abs = path.join(dir, entry);
            try {
                const st = await fs.stat(abs);
                if (now - st.mtimeMs > RETENTION_MS) {
                    await fs.unlink(abs);
                    removed++;
                }
            }
            catch {
                /* skip */
            }
        }
    }
    catch {
        /* no dir */
    }
    return removed;
}
/**
 * Clip text and, when clipped, append a spill path marker.
 * Returns the clipped text (possibly with spill marker).
 */
async function clipWithSpill(workspaceRoot, toolName, text, max, clipFn) {
    const t = String(text ?? '');
    if (t.length <= max + exports.CLIP_SLACK_CHARS)
        return t;
    const clipped = clipFn(toolName, t, max);
    const spillPath = await spillToolOutput(workspaceRoot, t, { toolName });
    if (!spillPath)
        return clipped;
    if (/full output saved to/i.test(clipped))
        return clipped;
    return `${clipped}\n…[full output saved to ${spillPath}]`;
}
//# sourceMappingURL=toolOutputSpill.js.map