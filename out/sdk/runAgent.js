"use strict";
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
exports.runAgent = runAgent;
exports.defaultHomeDir = defaultHomeDir;
const fs = __importStar(require("fs"));
const fsp = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const gitPatch_1 = require("./gitPatch");
const paths_1 = require("../storage/paths");
const hostContext_1 = require("./hostContext");
const sessionContext_1 = require("../storage/sessionContext");
function loadVscodeRuntime() {
    // The published package resolves `vscode` to packages/vscode, not the editor.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('vscode');
}
async function resolveNumCtx(llm) {
    const { refreshLlamaSlots, effectiveContextBudget, cachedLlamaSlots } = await Promise.resolve().then(() => __importStar(require('../agent/llamaSlots')));
    const configured = llm.numCtx && llm.numCtx > 0 ? llm.numCtx : 32768;
    try {
        await refreshLlamaSlots({
            serverId: llm.serverId || 'default',
            model: llm.model,
            baseUrl: llm.baseUrl,
            apiKey: llm.apiKey,
            configuredCtx: configured,
        });
    }
    catch {
        /* probe is best-effort, same as CodeForge headless */
    }
    const caps = cachedLlamaSlots(llm.serverId || 'default', llm.model);
    const probed = effectiveContextBudget(undefined, caps);
    const hard = Number(process.env.CODEFORGE_BENCH_NUM_CTX);
    const fromEnv = Number.isFinite(hard) && hard >= 2048 ? Math.floor(hard) : 0;
    return fromEnv || probed || configured;
}
async function connectCatalogMcp(catalogHome, output) {
    const { initMcp, getMcp } = await Promise.resolve().then(() => __importStar(require('../mcp/mcpClient')));
    const { loadCursorMcpJsonFile } = await Promise.resolve().then(() => __importStar(require('../mcp/mcpJsonFile')));
    const mcp = initMcp(output);
    let servers = [];
    try {
        servers = loadCursorMcpJsonFile(path.join(catalogHome, 'mcp.json'));
    }
    catch (err) {
        output.appendLine(`MCP catalog skipped: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (servers.length) {
        try {
            await mcp.refresh(servers, { force: true });
        }
        catch (err) {
            output.appendLine(`MCP refresh failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    return getMcp()?.listTools().length ?? 0;
}
async function runAgent(opts) {
    const workspace = path.resolve(opts.workspace);
    if (!opts.task?.trim()) {
        throw new Error('NotRun: task is empty');
    }
    if (!fs.existsSync(workspace) || !fs.statSync(workspace).isDirectory()) {
        throw new Error(`NotRun: workspace not found: ${workspace}`);
    }
    if (!opts.llm?.baseUrl?.trim() || !opts.llm?.model?.trim()) {
        throw new Error('NotRun: llm.baseUrl and llm.model are required');
    }
    const started = Date.now();
    const catalogHome = opts.profileHome?.trim() || (0, hostContext_1.catalogHomeDir)();
    const ownHome = !opts.codeforgeHome;
    const home = opts.codeforgeHome ?? (await fsp.mkdtemp((0, hostContext_1.tmpHomePrefix)()));
    return (0, sessionContext_1.runWithSession)({
        home,
        workspace,
        sessionId: opts.sessionId,
        profileHome: catalogHome,
        hostPolicy: opts.hostPolicy === 'managed-services' ? 'managed-services' : undefined,
        unattended: opts.hostPolicy !== 'managed-services',
    }, () => thisRun(opts, workspace, started, catalogHome, ownHome, home));
}
async function thisRun(opts, workspace, started, catalogHome, ownHome, home) {
    const weak = opts.weakProfile !== false;
    const mode = opts.mode ?? 'agent';
    const vscode = loadVscodeRuntime();
    const numCtx = await resolveNumCtx(opts.llm);
    vscode.__setWorkspace(workspace);
    const hostConfig = (0, hostContext_1.defaultHarnessConfig)(numCtx, weak);
    if (opts.hostPolicy === 'managed-services') {
        hostConfig['codeforge.ai.separateFreedom'] = true;
        hostConfig['codeforge.ai.allowAll'] = false;
        hostConfig['codeforge.ai.autoApprove'] = [];
        hostConfig['codeforge.ai.autoApproveEdits'] = false;
        // bubblewrap is preferred. When the Worker has already dropped to a per-client user,
        // restricted only scrubs the environment; file isolation is the Linux user.
        hostConfig['codeforge.ai.shellSandbox'] =
            process.env.CODEFORGE_UID_JAIL === '1' ? 'restricted' : 'isolated';
        hostConfig['codeforge.ai.fullAgentFreedom'] = true;
    }
    vscode.__setConfig({ ...hostConfig, ...(opts.config ?? {}) });
    vscode.__setDiagnostics(new Map());
    const { initApprovalPolicy } = await Promise.resolve().then(() => __importStar(require('../policy/approvalPolicy')));
    const { initGovernanceStore } = await Promise.resolve().then(() => __importStar(require('../governance/governanceStore')));
    const { initTrace } = await Promise.resolve().then(() => __importStar(require('../storage/traceService')));
    const { getSkillsRules } = await Promise.resolve().then(() => __importStar(require('../skills/skillsRulesLoader')));
    const { VSCodeAIBridge } = await Promise.resolve().then(() => __importStar(require('../bridge/vscodeBridge')));
    const { runAgentWithTools } = await Promise.resolve().then(() => __importStar(require('../agent/agentLoop')));
    const { runOrchestrated } = await Promise.resolve().then(() => __importStar(require('../agent/orchestratorRun')));
    const { resolveProfileForRun } = await Promise.resolve().then(() => __importStar(require('../agent/modelProfile')));
    const { createProtocolAggregator, flushRunTelemetry } = await Promise.resolve().then(() => __importStar(require('../agent/protocolTelemetry')));
    const { setUnattendedApprovals } = await Promise.resolve().then(() => __importStar(require('../ui/approvalDialog')));
    const { SessionStore } = await Promise.resolve().then(() => __importStar(require('../sessions/sessionStore')));
    const { initProjectWiki } = await Promise.resolve().then(() => __importStar(require('../memory/projectWiki')));
    const { NativeWikiMemoryProvider, registerNativeMemoryScopes, setMemoryProvider } = await Promise.resolve().then(() => __importStar(require('../memory')));
    const { ensureHomeLayout } = await Promise.resolve().then(() => __importStar(require('../storage/paths')));
    const output = vscode.window.createOutputChannel('CodeForge Harness');
    const ctx = (0, hostContext_1.fakeExtensionContext)();
    await ensureHomeLayout();
    initApprovalPolicy(ctx);
    initGovernanceStore(ctx);
    initTrace(output);
    await getSkillsRules().reload((0, hostContext_1.packageRoot)());
    await initProjectWiki(workspace);
    registerNativeMemoryScopes(workspace);
    setMemoryProvider(new NativeWikiMemoryProvider(workspace));
    setUnattendedApprovals(opts.hostPolicy !== 'managed-services');
    const connectMcp = opts.connectMcp ?? !process.env.JEST_WORKER_ID;
    let mcpToolCount = 0;
    if (connectMcp) {
        mcpToolCount = await connectCatalogMcp(catalogHome, output);
    }
    else {
        const { initMcp, getMcp } = await Promise.resolve().then(() => __importStar(require('../mcp/mcpClient')));
        initMcp(output);
        mcpToolCount = getMcp()?.listTools().length ?? 0;
    }
    const sessions = new SessionStore(ctx);
    await sessions.whenReady();
    let sessionId = opts.sessionId?.trim() || '';
    if (sessionId) {
        await sessions.ensureSession(sessionId, {
            task: opts.task,
            model: opts.llm.model,
            serverName: opts.llm.serverId,
        });
    }
    const sampling = opts.llm.sampling;
    const modelProfile = resolveProfileForRun(opts.llm.serverId || 'default', opts.llm.model, sampling);
    const protocolAgg = createProtocolAggregator();
    const activities = [];
    let modelCallCount = 0;
    let tokensIn = 0;
    let tokensOut = 0;
    let usageReported = true;
    let loopExit;
    let reply = '';
    let orchestrated = false;
    const timeoutMs = opts.limits?.timeoutMs;
    const abort = new AbortController();
    const timer = timeoutMs && timeoutMs > 0
        ? setTimeout(() => abort.abort(), timeoutMs)
        : undefined;
    try {
        const bridge = new VSCodeAIBridge(output);
        bridge.setFallbackWorkspaceRoot(workspace);
        const agentOpts = {
            modelProfile,
            bridge,
            provider: opts.llm.provider || 'openai',
            apiKey: opts.llm.apiKey || '',
            model: opts.llm.model,
            baseUrl: opts.llm.baseUrl.replace(/\/$/, ''),
            workspaceRoot: workspace,
            task: opts.task,
            history: opts.history ?? [],
            cancelled: () => abort.signal.aborted,
            abortSignal: abort.signal,
            numCtx,
            forceJson: opts.llm.forceJson,
            maxSteps: opts.limits?.maxSteps ?? 30,
            hardCap: opts.limits?.hardCap ?? 100,
            weakProfile: weak,
            forceContractClass: (weak ? 'weak' : 'strong'),
            ...(weak ? {} : { forceMutationSurface: 'edit-write' }),
            isolated: !sessionId,
            humanInLoop: false,
            sampling,
            serverId: opts.llm.serverId || 'default',
            sessionStore: sessionId ? sessions : undefined,
            sessionId: sessionId || null,
            askMode: mode === 'ask',
            exploreOnly: mode === 'explore',
            planMode: mode === 'plan',
            onActivity: (ev) => {
                activities.push({
                    kind: ev.kind,
                    label: ev.label,
                    detail: ev.detail,
                    toolStatus: ev.toolStatus,
                });
                protocolAgg.observe(ev);
            },
            onLoopExit: (exit) => {
                loopExit = exit;
            },
            onModelCall: (call) => {
                modelCallCount += 1;
                if (call.tokensIn === undefined || call.tokensOut === undefined) {
                    usageReported = false;
                    return;
                }
                tokensIn += call.tokensIn;
                tokensOut += call.tokensOut;
            },
        };
        if (mode === 'agent') {
            const planned = await runOrchestrated(agentOpts, { forced: false });
            if (planned !== undefined) {
                orchestrated = true;
                reply = planned;
            }
            else {
                reply = await runAgentWithTools(agentOpts);
            }
        }
        else {
            reply = await runAgentWithTools(agentOpts);
        }
        const planDone = /Progress\s*\((\d+)\/\1\s+done\)/i.exec(String(reply || ''));
        if (planDone && !/\bis blocked\b/i.test(String(reply || ''))) {
            loopExit = 'done';
        }
        else if (!loopExit) {
            loopExit = 'done';
        }
        if (abort.signal.aborted && loopExit !== 'cancelled') {
            loopExit = 'cancelled';
        }
    }
    catch (err) {
        reply = err instanceof Error ? err.message : String(err);
        loopExit = abort.signal.aborted ? 'cancelled' : 'error';
    }
    finally {
        if (timer)
            clearTimeout(timer);
        setUnattendedApprovals(false);
        const elapsedMs = Date.now() - started;
        try {
            flushRunTelemetry({
                serverId: opts.llm.serverId || 'default',
                model: opts.llm.model,
                source: 'bench',
                loopExit: loopExit ?? 'error',
                elapsedMs,
                aggregator: protocolAgg,
            });
        }
        catch {
            /* best-effort, same as CodeForge headless */
        }
        if (ownHome) {
            await fsp.rm(home, { recursive: true, force: true }).catch(() => undefined);
        }
    }
    const git = (0, gitPatch_1.collectGitPatch)(workspace);
    const snap = protocolAgg.snapshot();
    return {
        loopExit: loopExit ?? 'error',
        reply,
        patch: git.patch,
        elapsedMs: Date.now() - started,
        toolLog: activities
            .filter(a => a.kind === 'tool' || a.kind === 'checkpoint')
            .map(a => `${a.toolStatus || a.kind || 'tool'} ${a.label || ''} ${String(a.detail || '').slice(0, 160)}`.trim()),
        workspace,
        model: opts.llm.model,
        orchestrated,
        contractClass: weak ? 'weak' : 'strong',
        modelCallCount,
        tokensIn,
        tokensOut,
        usageReported: modelCallCount > 0 && usageReported,
        protocol: snap.protocol,
        mcpToolCount,
        ...(git.error ? { patchError: git.error } : {}),
    };
}
function defaultHomeDir() {
    return (0, paths_1.homeRoot)();
}
//# sourceMappingURL=runAgent.js.map