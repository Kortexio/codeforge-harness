"use strict";
/**
 * Append-only transcript of a chat, one JSON line per event.
 * Lives under ~/.CodeForge/projects/<workspaceHash>/transcripts/ so the model
 * can read it after compaction without putting the file in the workspace.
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
exports.projectStoreDir = projectStoreDir;
exports.transcriptsDir = transcriptsDir;
exports.safeTranscriptId = safeTranscriptId;
exports.transcriptPath = transcriptPath;
exports.prepareTranscriptEntry = prepareTranscriptEntry;
exports.appendTranscript = appendTranscript;
exports.removeTranscript = removeTranscript;
exports.transcriptUsageBlock = transcriptUsageBlock;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const RESULT_CAP = 4000;
const queues = new Map();
function projectStoreDir(workspaceRoot) {
    return path.join((0, paths_1.homeRoot)(), 'projects', (0, paths_1.workspaceHash)(workspaceRoot));
}
function transcriptsDir(workspaceRoot) {
    return path.join(projectStoreDir(workspaceRoot), 'transcripts');
}
function safeTranscriptId(sessionId) {
    const safe = sessionId.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 180);
    return safe || 'session';
}
function transcriptPath(workspaceRoot, sessionId) {
    return path.join(transcriptsDir(workspaceRoot), `${safeTranscriptId(sessionId)}.jsonl`);
}
function spillPath(output) {
    const m = output.match(/\.CodeForge[/\\]tool-output[/\\][^\s"'`]+/);
    return m?.[0];
}
function clipArgs(args) {
    const out = {};
    for (const [key, value] of Object.entries(args)) {
        if (typeof value === 'string')
            out[key] = value.length > 500 ? `${value.slice(0, 500)}…` : value;
        else if (typeof value === 'number' || typeof value === 'boolean' || value == null)
            out[key] = value;
        else
            out[key] = '[omitted]';
    }
    return out;
}
function prepareTranscriptEntry(entry) {
    if (entry.type === 'tool_result') {
        const spill = entry.spill || spillPath(entry.output);
        const output = entry.output.length > RESULT_CAP ? `${entry.output.slice(0, RESULT_CAP)}…` : entry.output;
        return spill ? { ...entry, output, spill } : { ...entry, output };
    }
    if (entry.type === 'tool_call') {
        return { ...entry, arguments: clipArgs(entry.arguments) };
    }
    return entry;
}
/** Append one event. Writes for the same file are serialized. */
function appendTranscript(workspaceRoot, sessionId, entry) {
    if (!workspaceRoot || !sessionId)
        return Promise.resolve();
    const file = transcriptPath(workspaceRoot, sessionId);
    const line = `${JSON.stringify(prepareTranscriptEntry(entry))}\n`;
    const prev = queues.get(file) ?? Promise.resolve();
    const next = prev
        .then(async () => {
        await (0, paths_1.ensureDir)(path.dirname(file));
        await fs.appendFile(file, line, 'utf8');
    })
        .catch(() => undefined);
    queues.set(file, next);
    return next;
}
async function removeTranscript(workspaceRoot, sessionId) {
    if (!workspaceRoot || !sessionId)
        return;
    const dir = transcriptsDir(workspaceRoot);
    const id = safeTranscriptId(sessionId);
    try {
        const names = await fs.readdir(dir);
        await Promise.all(names
            .filter(name => name === `${id}.jsonl` || name.startsWith(`${id}.sub-`))
            .map(name => fs.unlink(path.join(dir, name)).catch(() => undefined)));
    }
    catch {
        /* no transcripts yet */
    }
}
/** Instruction block appended to a compaction summary. */
function transcriptUsageBlock(filePath) {
    if (!filePath)
        return '';
    return [
        '',
        '### Transcript',
        `Full transcript: ${filePath}`,
        'Search it when compaction dropped a detail: the exact user wording, file paths, errors, and decisions.',
        'Use search on that file with a keyword first, then read a small window around the hit. Do not read the whole file.',
        'A line with "type":"rewind" means every event before it, from that message index onward, was undone.',
    ].join('\n');
}
//# sourceMappingURL=transcriptLog.js.map