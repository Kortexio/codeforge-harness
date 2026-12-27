"use strict";
/**
 * Optional remote worker: same local worker binary on another machine.
 * The laptop SecretStorage is not read. The remote machine supplies its own model URL and key.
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
exports.remoteCloneDir = remoteCloneDir;
exports.prepareRemoteWorkspace = prepareRemoteWorkspace;
exports.runRemoteWorker = runRemoteWorker;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const copyHarnessFiles_1 = require("./copyHarnessFiles");
function remoteCloneDir() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'cf-remote-clone-'));
}
function prepareRemoteWorkspace(sourceWorkspace, cloneDir) {
    return (0, copyHarnessFiles_1.copyHarnessFiles)(sourceWorkspace, cloneDir);
}
function runRemoteWorker(request) {
    if (!request.host.trim() || !request.repoUrl.trim()) {
        return { ok: false, branch: request.branch, oracleLog: '', detail: 'NotRun: host and repo URL are required' };
    }
    if (!request.modelBaseUrl.trim()) {
        return { ok: false, branch: request.branch, oracleLog: '', detail: 'NotRun: remote model URL is required' };
    }
    const remoteDir = `/tmp/codeforge-remote-${Date.now()}`;
    const clone = (0, child_process_1.spawnSync)('ssh', [request.host, `git clone --branch ${shellQuote(request.branch)} ${shellQuote(request.repoUrl)} ${shellQuote(remoteDir)}`], { encoding: 'utf8', windowsHide: true });
    if (clone.status !== 0) {
        return {
            ok: false,
            branch: request.branch,
            oracleLog: '',
            detail: `NotRun: remote clone failed: ${(clone.stderr || clone.stdout || '').trim()}`,
        };
    }
    const staging = remoteCloneDir();
    try {
        (0, copyHarnessFiles_1.copyHarnessFiles)(request.sourceWorkspace, staging);
        for (const rel of ['.CodeForge/oracle.json', '.CodeForge/loop/checks.lock']) {
            const local = path.join(staging, rel);
            if (!fs.existsSync(local))
                continue;
            const remotePath = `${remoteDir}/${rel.replace(/\\/g, '/')}`;
            (0, child_process_1.spawnSync)('ssh', [request.host, `mkdir -p ${shellQuote(path.posix.dirname(remotePath))}`], {
                windowsHide: true,
            });
            const copied = (0, child_process_1.spawnSync)('scp', [local, `${request.host}:${remotePath}`], {
                encoding: 'utf8',
                windowsHide: true,
            });
            if (copied.status !== 0) {
                return {
                    ok: false,
                    branch: request.branch,
                    oracleLog: '',
                    detail: `NotRun: could not copy ${rel} to the remote workspace`,
                };
            }
        }
        const keyExport = request.modelApiKey
            ? `CODEFORGE_WORKER_API_KEY=${shellQuote(request.modelApiKey)} `
            : '';
        const run = (0, child_process_1.spawnSync)('ssh', [
            request.host,
            `${keyExport}CODEFORGE_MODEL_BASE_URL=${shellQuote(request.modelBaseUrl)} codeforge worker run --workspace ${shellQuote(remoteDir)} --task ${shellQuote(request.task)}`,
        ], { encoding: 'utf8', windowsHide: true });
        const log = `${run.stdout || ''}${run.stderr || ''}`;
        return {
            ok: run.status === 0,
            branch: request.branch,
            oracleLog: log,
            detail: run.status === 0 ? 'remote worker finished' : `remote worker exit ${run.status ?? 1}`,
        };
    }
    finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
}
function shellQuote(value) {
    return `'${String(value).replace(/'/g, `'\\''`)}'`;
}
//# sourceMappingURL=remoteWorker.js.map