"use strict";
/**
 * Hand a chat session to the local worker and refuse a second writer on that session.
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
exports.workerScriptPath = workerScriptPath;
exports.handoffSessionToWorker = handoffSessionToWorker;
exports.runThreadWorker = runThreadWorker;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const workerRecord_1 = require("./workerRecord");
function workerScriptPath(extensionPath) {
    const candidates = [
        path.join(extensionPath, '..', '..', 'scripts', 'codeforge-worker.mjs'),
        path.join(extensionPath, 'scripts', 'codeforge-worker.mjs'),
    ];
    return candidates.find(file => fs.existsSync(file));
}
function handoffSessionToWorker(input) {
    if ((0, workerRecord_1.workerOwnsSession)(input.sessionId)) {
        return { ok: false, detail: 'A worker already owns this session.' };
    }
    const script = workerScriptPath(input.extensionPath);
    if (!script) {
        return { ok: false, detail: 'NotRun: worker script is missing.' };
    }
    if (input.apiKey?.trim()) {
        (0, workerRecord_1.writeWorkerSecret)(input.serverId, input.apiKey.trim());
    }
    const child = (0, child_process_1.spawn)(process.execPath, [
        script,
        'run',
        '--workspace',
        input.workspace,
        '--task',
        input.task,
        '--session',
        input.sessionId,
        '--server',
        input.serverId,
        ...(input.model ? ['--model', input.model] : []),
    ], {
        cwd: input.workspace,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: {
            ...process.env,
            CODEFORGE_WORKER: '1',
            ...(input.apiKey?.trim() ? { CODEFORGE_WORKER_API_KEY: input.apiKey.trim() } : {}),
        },
    });
    child.unref();
    if (!child.pid) {
        return { ok: false, detail: 'NotRun: worker process did not start.' };
    }
    return { ok: true, pid: child.pid };
}
/** Starts a worker for one coordinator thread and waits until that process exits. */
function runThreadWorker(input) {
    const script = workerScriptPath(input.extensionPath);
    if (!script) {
        return Promise.resolve({ ok: false, report: 'NotRun: worker script is missing.' });
    }
    if (input.apiKey?.trim()) {
        (0, workerRecord_1.writeWorkerSecret)(input.serverId, input.apiKey.trim());
    }
    return new Promise(resolve => {
        const child = (0, child_process_1.spawn)(process.execPath, [
            script,
            'run',
            '--workspace',
            input.workspace,
            '--task',
            input.task,
            '--server',
            input.serverId,
            ...(input.model ? ['--model', input.model] : []),
        ], {
            cwd: input.workspace,
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
            env: {
                ...process.env,
                CODEFORGE_WORKER: '1',
                ...(input.apiKey?.trim() ? { CODEFORGE_WORKER_API_KEY: input.apiKey.trim() } : {}),
            },
        });
        let out = '';
        child.stdout?.on('data', chunk => {
            out += String(chunk);
        });
        child.stderr?.on('data', chunk => {
            out += String(chunk);
        });
        child.on('error', err => {
            resolve({ ok: false, report: err.message });
        });
        child.on('close', code => {
            resolve({
                ok: code === 0,
                report: out.trim() || (code === 0 ? 'thread finished' : `thread worker exit ${code ?? 1}`),
            });
        });
    });
}
//# sourceMappingURL=handoff.js.map