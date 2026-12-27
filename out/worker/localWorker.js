"use strict";
/**
 * Local worker: runs one Agent session outside the IDE window.
 * Uses the real CodeForge home, forces the Plan 1 isolated jail, and writes state.db.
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
exports.forceWorkerSandboxEnv = forceWorkerSandboxEnv;
exports.assertWorkerIsolation = assertWorkerIsolation;
exports.resolveWorkerApiKey = resolveWorkerApiKey;
exports.isLoopbackUrl = isLoopbackUrl;
exports.runLocalWorker = runLocalWorker;
exports.resumeWorkerState = resumeWorkerState;
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const runtime_1 = require("../sandbox/runtime");
const isolatedJail_1 = require("../sandbox/isolatedJail");
const sessionStore_1 = require("../sessions/sessionStore");
const paths_1 = require("../storage/paths");
const approvalDialog_1 = require("../ui/approvalDialog");
const workerRecord_1 = require("./workerRecord");
function forceWorkerSandboxEnv() {
    process.env.CODEFORGE_WORKER = '1';
    if (!process.env.CODEFORGE_HOME?.trim()) {
        process.env.CODEFORGE_HOME = path.join(os.homedir(), '.CodeForge');
    }
}
async function assertWorkerIsolation(workspace) {
    if (!(0, isolatedJail_1.isolatedHelperAvailable)()) {
        throw new Error('isolated sandbox refused: helper is not available');
    }
    const outside = path.join(os.tmpdir(), `cf-worker-out-${Date.now()}.txt`);
    const command = `node -e "require('fs').writeFileSync(${JSON.stringify(outside)}, 'x')"`;
    const result = await (0, runtime_1.runSandboxed)({
        cwd: workspace,
        command,
        level: 'isolated',
        timeoutMs: 30_000,
    });
    const escaped = fs.existsSync(outside);
    fs.rmSync(outside, { force: true });
    if (escaped || result.exitCode === 0) {
        throw new Error('isolated sandbox refused: write outside the workspace succeeded');
    }
}
function resolveWorkerApiKey(serverId, settingsKey) {
    const fromStore = (0, workerRecord_1.readWorkerSecret)(serverId);
    const key = (fromStore || settingsKey || '').trim();
    return key;
}
function isLoopbackUrl(baseUrl) {
    try {
        const host = new URL(String(baseUrl || '')).hostname.toLowerCase();
        return host === 'localhost' || host === '127.0.0.1' || host === '::1';
    }
    catch {
        return false;
    }
}
async function runLocalWorker(opts) {
    forceWorkerSandboxEnv();
    (0, approvalDialog_1.setUnattendedApprovals)(true);
    const workspace = path.resolve(opts.workspace);
    if (!fs.existsSync(workspace)) {
        return { ok: false, sessionId: opts.sessionId ?? '', reply: '', detail: `NotRun: workspace not found: ${workspace}` };
    }
    await assertWorkerIsolation(workspace);
    const apiKey = (opts.apiKey || resolveWorkerApiKey(opts.serverId || 'default', undefined)).trim();
    if (!apiKey && !isLoopbackUrl(opts.baseUrl)) {
        return { ok: false, sessionId: opts.sessionId ?? '', reply: '', detail: 'NotRun: server API key is missing' };
    }
    const vscode = await Promise.resolve().then(() => __importStar(require('vscode')));
    const { initApprovalPolicy } = await Promise.resolve().then(() => __importStar(require('../policy/approvalPolicy')));
    const { initGovernanceStore, getGovernanceStore } = await Promise.resolve().then(() => __importStar(require('../governance/governanceStore')));
    const { VSCodeAIBridge } = await Promise.resolve().then(() => __importStar(require('../bridge/vscodeBridge')));
    const { runAgentWithTools } = await Promise.resolve().then(() => __importStar(require('../agent/agentLoop')));
    const context = fakeWorkerContext();
    initApprovalPolicy(context);
    initGovernanceStore(context);
    await getGovernanceStore().setEnabled('guardrail', 'guard.require-build-after-writes', true);
    const sessions = new sessionStore_1.SessionStore(context);
    await sessions.whenReady();
    let sessionId = opts.sessionId?.trim() || '';
    if (sessionId && (0, workerRecord_1.workerOwnsSession)(sessionId) && (0, workerRecord_1.readWorkerRecord)(sessionId)?.pid !== process.pid) {
        return { ok: false, sessionId, reply: '', detail: 'NotRun: another worker already owns this session' };
    }
    if (sessionId) {
        await sessions.ensureSession(sessionId, { task: opts.task, model: opts.model, serverName: opts.serverId });
    }
    else {
        const created = await sessions.create({ task: opts.task, model: opts.model, serverName: opts.serverId });
        sessionId = created.id;
    }
    await sessions.updateState(sessionId, 'running');
    const record = {
        sessionId,
        workspace,
        pid: process.pid,
        startedAt: new Date().toISOString(),
        state: 'running',
        task: opts.task,
    };
    (0, workerRecord_1.writeWorkerRecord)(record);
    const bridge = new VSCodeAIBridge(vscode.window.createOutputChannel('CodeForge Worker'));
    bridge.setFallbackWorkspaceRoot(workspace);
    let loopExit = 'error';
    try {
        const reply = await runAgentWithTools({
            bridge,
            provider: opts.provider || 'openai',
            apiKey,
            model: opts.model || 'worker',
            baseUrl: opts.baseUrl || '',
            workspaceRoot: workspace,
            task: opts.task,
            history: [],
            cancelled: () => false,
            sessionStore: sessions,
            sessionId,
            humanInLoop: false,
            serverId: opts.serverId,
            onLoopExit: exit => {
                loopExit = exit;
            },
        });
        const ok = loopExit === 'done';
        await sessions.appendMessage(sessionId, 'assistant', reply);
        await sessions.updateState(sessionId, ok ? 'completed' : 'failed');
        (0, workerRecord_1.writeWorkerRecord)({ ...record, state: ok ? 'completed' : 'failed' });
        return { ok, sessionId, reply, detail: ok ? 'completed' : `loop exit ${loopExit}` };
    }
    catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        await sessions.updateState(sessionId, 'failed');
        (0, workerRecord_1.writeWorkerRecord)({ ...record, state: 'failed' });
        return { ok: false, sessionId, reply: '', detail };
    }
    finally {
        (0, approvalDialog_1.setUnattendedApprovals)(false);
    }
}
function resumeWorkerState(sessionId) {
    const record = (0, workerRecord_1.readWorkerRecord)(sessionId);
    if (!record)
        return 'missing';
    if (record.state === 'running' && (0, workerRecord_1.pidAlive)(record.pid))
        return 'running';
    if (record.state === 'running')
        return 'failed';
    return record.state;
}
function fakeWorkerContext() {
    const store = new Map();
    return {
        subscriptions: [],
        workspaceState: {
            get: (k, d) => (store.has(`ws:${k}`) ? store.get(`ws:${k}`) : d),
            update: async (k, v) => {
                store.set(`ws:${k}`, v);
            },
            keys: () => [...store.keys()].filter(k => k.startsWith('ws:')).map(k => k.slice(3)),
        },
        globalState: {
            get: (k, d) => (store.has(`g:${k}`) ? store.get(`g:${k}`) : d),
            update: async (k, v) => {
                store.set(`g:${k}`, v);
            },
            keys: () => [...store.keys()].filter(k => k.startsWith('g:')).map(k => k.slice(2)),
            setKeysForSync: () => undefined,
        },
        secrets: {
            get: async () => undefined,
            store: async () => undefined,
            delete: async () => undefined,
            onDidChange: () => ({ dispose() { } }),
        },
        extensionPath: (0, paths_1.homeRoot)(),
    };
}
//# sourceMappingURL=localWorker.js.map