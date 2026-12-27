"use strict";
/**
 * SDK attachments — files, images, and URLs for a chat turn. No vscode.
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
exports.attachmentFromPath = attachmentFromPath;
exports.attachmentFromHttpUrl = attachmentFromHttpUrl;
exports.buildAttachmentPayload = buildAttachmentPayload;
exports.composeUserTurn = composeUserTurn;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const crypto_1 = require("crypto");
const MAX_TEXT_CHARS = 12_000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const TEXT_EXT = new Set([
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.md', '.txt', '.css', '.scss',
    '.html', '.htm', '.xml', '.yml', '.yaml', '.toml', '.ini', '.cfg', '.py', '.rs', '.go',
    '.java', '.kt', '.cs', '.fs', '.cpp', '.c', '.h', '.hpp', '.sql', '.sh', '.ps1',
]);
function sniffImageMime(buf) {
    if (buf[0] === 0x89 && buf[1] === 0x50)
        return 'image/png';
    if (buf[0] === 0xff && buf[1] === 0xd8)
        return 'image/jpeg';
    if (buf[0] === 0x47 && buf[1] === 0x49)
        return 'image/gif';
    if (buf[0] === 0x52 && buf[1] === 0x49)
        return 'image/webp';
    return undefined;
}
function attachmentFromPath(workspace, inputPath) {
    const abs = path.isAbsolute(inputPath) ? inputPath : path.join(workspace, inputPath);
    const rel = path.relative(workspace, abs).replace(/\\/g, '/');
    const label = rel && !rel.startsWith('..') ? rel : path.basename(abs);
    if (!fs.existsSync(abs)) {
        throw new Error(`NotRun: attachment not found: ${inputPath}`);
    }
    const st = fs.statSync(abs);
    if (st.isDirectory()) {
        return { id: (0, crypto_1.randomUUID)(), kind: 'uri', label, path: label, onDisk: true, directory: true };
    }
    const buf = fs.readFileSync(abs);
    const mime = sniffImageMime(buf);
    if (mime) {
        if (buf.length > MAX_IMAGE_BYTES) {
            throw new Error(`NotRun: image attachment exceeds ${MAX_IMAGE_BYTES} bytes: ${label}`);
        }
        return {
            id: (0, crypto_1.randomUUID)(),
            kind: 'image',
            label,
            path: label,
            mime,
            dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
            onDisk: true,
        };
    }
    const ext = path.extname(abs).toLowerCase();
    if (TEXT_EXT.has(ext) || !buf.includes(0)) {
        return {
            id: (0, crypto_1.randomUUID)(),
            kind: 'text',
            label,
            path: label,
            text: buf.toString('utf8').slice(0, MAX_TEXT_CHARS),
            onDisk: true,
        };
    }
    return {
        id: (0, crypto_1.randomUUID)(),
        kind: 'uri',
        label,
        path: label,
        text: `(binary attachment, ${buf.length} bytes)`,
        onDisk: true,
    };
}
function attachmentFromHttpUrl(url) {
    const trimmed = url.trim();
    return { id: (0, crypto_1.randomUUID)(), kind: 'uri', label: trimmed, url: trimmed };
}
function buildAttachmentPayload(attachments) {
    const parts = [];
    const images = [];
    for (const a of attachments) {
        if (a.onDisk && a.path && a.kind !== 'image') {
            if (a.directory) {
                parts.push(`### Attached folder: ${a.path}\nNot inlined. Call list on this path before relying on its contents.`);
            }
            else if (a.kind === 'text') {
                parts.push(`### Attached file: ${a.path}\nNot inlined. Call read on this path before relying on its contents.`);
            }
            else {
                parts.push(`### Attached file: ${a.path}\n${a.text ?? 'Not inlined.'}`);
            }
        }
        else if (a.kind === 'image' && a.dataUrl) {
            images.push({ mime: a.mime || 'image/png', dataUrl: a.dataUrl, label: a.label });
            parts.push(`### Attached image: ${a.label}\n(Image attached for visual analysis.)`);
        }
        else if (a.kind === 'uri' && a.url && !a.text) {
            parts.push(`### Attached link: ${a.url}\n${a.url}`);
        }
        else if (a.kind === 'text' || a.text) {
            parts.push(`### Attached: ${a.label}\n\`\`\`\n${a.text ?? ''}\n\`\`\``);
        }
        else if (a.url) {
            parts.push(`### Attached link: ${a.url}\n${a.url}`);
        }
    }
    return {
        textBlock: parts.join('\n\n'),
        images,
        chips: attachments.map(a => ({ label: a.label, ...(a.onDisk && a.path ? { path: a.path } : {}), kind: a.kind })),
    };
}
function composeUserTurn(task, attachments) {
    if (!attachments.length)
        return { bubble: task, llmContent: task, agentTask: task, images: [], chips: [] };
    const payload = buildAttachmentPayload(attachments);
    const agentTask = payload.textBlock ? `${task}\n\n${payload.textBlock}` : task;
    const llmContent = payload.images.length
        ? `${agentTask}\n\n(Attached images: ${payload.images.map(i => i.label || 'image').join(', ')})`
        : agentTask;
    return { bubble: task, llmContent, agentTask, images: payload.images, chips: payload.chips };
}
//# sourceMappingURL=attachments.js.map