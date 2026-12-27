"use strict";
/**
 * Local notepad memories under {workspace}/.CodeForge/memory/notepad.json.
 * Injected via @note mentions — no cloud sync.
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
exports.listNotes = listNotes;
exports.getNote = getNote;
exports.upsertNote = upsertNote;
exports.deleteNote = deleteNote;
exports.formatNoteForContext = formatNoteForContext;
exports.slugify = slugify;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
function filePath(workspaceFolder) {
    return path.join((0, paths_1.projectMemoryDir)(workspaceFolder), 'notepad.json');
}
async function loadRaw(workspaceFolder) {
    try {
        const raw = await fs.readFile(filePath(workspaceFolder), 'utf8');
        const data = JSON.parse(raw);
        return { notes: Array.isArray(data.notes) ? data.notes : [] };
    }
    catch {
        return { notes: [] };
    }
}
async function saveRaw(data, workspaceFolder) {
    await (0, paths_1.ensureDir)((0, paths_1.projectMemoryDir)(workspaceFolder));
    await fs.writeFile(filePath(workspaceFolder), JSON.stringify(data, null, 2), 'utf8');
}
async function listNotes(workspaceFolder) {
    const data = await loadRaw(workspaceFolder);
    return [...data.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
async function getNote(idOrTitle, workspaceFolder) {
    const notes = await listNotes(workspaceFolder);
    const key = idOrTitle.trim().toLowerCase();
    return notes.find(n => n.id === idOrTitle || n.title.toLowerCase() === key || slugify(n.title) === key);
}
async function upsertNote(input, workspaceFolder) {
    const data = await loadRaw(workspaceFolder);
    const title = input.title.trim() || 'Untitled';
    const now = new Date().toISOString();
    const existingIdx = input.id
        ? data.notes.findIndex(n => n.id === input.id)
        : data.notes.findIndex(n => n.title.toLowerCase() === title.toLowerCase());
    if (existingIdx >= 0) {
        const prev = data.notes[existingIdx];
        const next = {
            ...prev,
            title,
            body: input.body,
            updatedAt: now,
        };
        data.notes[existingIdx] = next;
        await saveRaw(data, workspaceFolder);
        return next;
    }
    const note = {
        id: `note-${Date.now().toString(36)}`,
        title,
        body: input.body,
        updatedAt: now,
    };
    data.notes.push(note);
    await saveRaw(data, workspaceFolder);
    return note;
}
async function deleteNote(id, workspaceFolder) {
    const data = await loadRaw(workspaceFolder);
    const before = data.notes.length;
    data.notes = data.notes.filter(n => n.id !== id);
    if (data.notes.length === before)
        return false;
    await saveRaw(data, workspaceFolder);
    return true;
}
/** Pure: format note body for agent context. */
function formatNoteForContext(note) {
    return `[Notepad: ${note.title}]\n${note.body}`.trim();
}
function slugify(title) {
    return String(title || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}
//# sourceMappingURL=notepad.js.map