"use strict";
/**
 * Terminal snapshots under ~/.CodeForge/projects/<hash>/terminals/.
 * The model reads them with search/read. Output is capped and files expire.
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
exports.terminalSnapshotPath = terminalSnapshotPath;
exports.writeTerminalSnapshot = writeTerminalSnapshot;
exports.scheduleTerminalSnapshot = scheduleTerminalSnapshot;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const environmentContext_1 = require("./environmentContext");
const MAX_BYTES = 200_000;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const latest = new Map();
const timers = new Map();
const pruned = new Set();
function terminalSnapshotPath(workspaceRoot, id) {
    const safe = id.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'terminal';
    return path.join((0, environmentContext_1.terminalsDir)(workspaceRoot), `${safe}.txt`);
}
function writeTerminalSnapshot(snap) {
    const key = `${snap.workspaceRoot}|${snap.id}`;
    latest.set(key, snap);
    const pending = timers.get(key);
    if (pending)
        clearTimeout(pending);
    timers.delete(key);
    flush(key);
}
/** Coalesce writes while the process is still running. */
function scheduleTerminalSnapshot(snap) {
    const key = `${snap.workspaceRoot}|${snap.id}`;
    latest.set(key, snap);
    if (timers.has(key))
        return;
    const timer = setTimeout(() => {
        timers.delete(key);
        flush(key);
    }, 1000);
    if (typeof timer.unref === 'function')
        timer.unref();
    timers.set(key, timer);
}
function flush(key) {
    const snap = latest.get(key);
    if (!snap)
        return;
    try {
        const dir = (0, environmentContext_1.terminalsDir)(snap.workspaceRoot);
        fs.mkdirSync(dir, { recursive: true });
        pruneDir(dir);
        const body = snap.output.length > MAX_BYTES ? snap.output.slice(snap.output.length - MAX_BYTES) : snap.output;
        const text = [
            `pid: ${snap.pid ?? ''}`,
            `cwd: ${snap.cwd}`,
            `command: ${snap.command}`,
            `started: ${snap.started}`,
            `exit_code: ${snap.exitCode ?? ''}`,
            `running: ${snap.running ? 'true' : 'false'}`,
            '---',
            body,
        ].join('\n');
        fs.writeFileSync(terminalSnapshotPath(snap.workspaceRoot, snap.id), text, 'utf8');
    }
    catch {
        /* a missing snapshot does not change the shell result */
    }
}
function pruneDir(dir) {
    if (pruned.has(dir))
        return;
    pruned.add(dir);
    let names = [];
    try {
        names = fs.readdirSync(dir);
    }
    catch {
        return;
    }
    const cutoff = Date.now() - RETENTION_MS;
    for (const name of names) {
        if (!name.endsWith('.txt'))
            continue;
        const file = path.join(dir, name);
        try {
            if (fs.statSync(file).mtimeMs < cutoff)
                fs.unlinkSync(file);
        }
        catch {
            /* ignore */
        }
    }
}
//# sourceMappingURL=terminalSnapshots.js.map