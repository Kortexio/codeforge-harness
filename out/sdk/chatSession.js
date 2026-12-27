"use strict";
/**
 * Headless chat host: session, modes, attachments, slash, streaming, steering.
 * Same agent path as CodeForge chat Agent mode, without the webview.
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
exports.ChatSession = exports.CONTINUE_TURN_PROMPT = void 0;
exports.openChatSession = openChatSession;
exports.newSessionId = newSessionId;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const crypto_1 = require("crypto");
const sessionStore_1 = require("../sessions/sessionStore");
const steeringQueue_1 = require("../agent/steeringQueue");
const chatLoop_1 = require("../agent/chatLoop");
const literalShell_1 = require("../agent/literalShell");
const agentLoop_1 = require("../agent/agentLoop");
const orchestratorRun_1 = require("../agent/orchestratorRun");
const reviewPipeline_1 = require("../agent/reviewPipeline");
const modelProfile_1 = require("../agent/modelProfile");
const vscodeBridge_1 = require("../bridge/vscodeBridge");
const approvalPolicy_1 = require("../policy/approvalPolicy");
const governanceStore_1 = require("../governance/governanceStore");
const traceService_1 = require("../storage/traceService");
const skillsRulesLoader_1 = require("../skills/skillsRulesLoader");
const projectWiki_1 = require("../memory/projectWiki");
const memory_1 = require("../memory");
const paths_1 = require("../storage/paths");
const sessionContext_1 = require("../storage/sessionContext");
const approvalDialog_1 = require("../ui/approvalDialog");
const projectInstructions_1 = require("../agent/projectInstructions");
const agentPrefs_1 = require("../settings/agentPrefs");
const structuredCompaction_1 = require("../agent/structuredCompaction");
const handoff_1 = require("../worker/handoff");
const coordinator_1 = require("../projects/coordinator");
const mcpClient_1 = require("../mcp/mcpClient");
const hostContext_1 = require("./hostContext");
const settingsSdk_1 = require("./settingsSdk");
const attachments_1 = require("./attachments");
const mentions_1 = require("./mentions");
const slashCommands_1 = require("./slashCommands");
const hostHooks_1 = require("./hostHooks");
exports.CONTINUE_TURN_PROMPT = 'Continue the unfinished work from the previous turn. Pick up from the last tool results and remaining plan items.';
function loadVscodeRuntime() {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('vscode');
}
class ChatSession {
    workspace;
    home;
    llm;
    mode;
    weak;
    connectMcp;
    store;
    sessionId = '';
    queue = new steeringQueue_1.SteeringQueue();
    abort;
    running = false;
    lastExit = 'done';
    loopTimer;
    runKind;
    opts;
    runtime;
    constructor(opts) {
        this.opts = opts;
        this.workspace = path.resolve(opts.workspace);
        this.home = opts.codeforgeHome?.trim() || (0, hostContext_1.catalogHomeDir)();
        this.llm = opts.llm;
        this.mode = opts.mode ?? 'agent';
        this.weak = opts.weakProfile !== false;
        this.connectMcp = opts.connectMcp ?? !process.env.JEST_WORKER_ID;
        if (opts.sessionId)
            this.sessionId = opts.sessionId;
        this.runtime = {
            home: this.home,
            workspace: this.workspace,
            sessionId: this.sessionId,
            hooks: {
                onApproval: opts.onApproval,
                onAskUser: opts.onAskUser,
                onNotify: opts.onNotify,
            },
            unattended: !opts.onApproval,
        };
    }
    inSession(fn) {
        this.runtime.sessionId = this.sessionId;
        this.runtime.workspace = this.workspace;
        this.runtime.home = this.home;
        return (0, sessionContext_1.runWithSession)(this.runtime, fn);
    }
    get id() {
        return this.sessionId;
    }
    get currentMode() {
        return this.mode;
    }
    get continueAvailable() {
        return this.lastExit === 'budget';
    }
    async open() {
        return this.inSession(() => this.openInSession());
    }
    async openInSession() {
        if (!fs.existsSync(this.workspace) || !fs.statSync(this.workspace).isDirectory()) {
            throw new Error(`NotRun: workspace not found: ${this.workspace}`);
        }
        const vscode = loadVscodeRuntime();
        vscode.__setWorkspace(this.workspace);
        vscode.__setConfig((0, hostContext_1.defaultHarnessConfig)(this.llm?.numCtx || 32768, this.weak));
        vscode.__setDiagnostics(new Map());
        const ctx = (0, hostContext_1.fakeExtensionContext)();
        await (0, paths_1.ensureHomeLayout)();
        (0, approvalPolicy_1.initApprovalPolicy)(ctx);
        (0, governanceStore_1.initGovernanceStore)(ctx);
        const output = vscode.window.createOutputChannel('CodeForge Harness');
        (0, traceService_1.initTrace)(output);
        await (0, skillsRulesLoader_1.getSkillsRules)().reload((0, hostContext_1.packageRoot)());
        await (0, projectWiki_1.initProjectWiki)(this.workspace);
        (0, memory_1.registerNativeMemoryScopes)(this.workspace);
        (0, memory_1.setMemoryProvider)(new memory_1.NativeWikiMemoryProvider(this.workspace));
        await settingsSdk_1.settingsSdk.open();
        await (0, agentPrefs_1.writeAiPrefs)({
            toolGroups: ['web', 'browser', 'computer', 'system', 'interaction', 'git', 'wiki', 'media'],
        });
        if (!this.llm) {
            const active = settingsSdk_1.settingsSdk.activeLlm();
            this.llm = {
                baseUrl: active.server.baseUrl,
                model: active.model,
                apiKey: active.apiKey,
                provider: active.server.kind,
                serverId: active.server.id,
                numCtx: active.server.numCtx,
                forceJson: active.server.forceJson,
                sampling: active.server.sampling,
            };
        }
        if (this.connectMcp) {
            const mcp = (0, mcpClient_1.initMcp)(output);
            const servers = settingsSdk_1.settingsSdk.mcpServers();
            if (servers.length)
                await mcp.refresh(servers, { force: true });
        }
        else {
            (0, mcpClient_1.initMcp)(output);
        }
        this.store = new sessionStore_1.SessionStore(ctx);
        await this.store.whenReady();
        if (this.sessionId) {
            await this.store.ensureSession(this.sessionId, {
                task: 'chat',
                model: this.llm.model,
                serverName: this.llm.serverId,
                mode: this.mode,
            });
        }
        else {
            const created = await this.store.create({
                task: 'chat',
                model: this.llm.model,
                serverName: this.llm.serverId,
                mode: this.mode,
            });
            this.sessionId = created.id;
            this.runtime.sessionId = this.sessionId;
        }
        return this.store.get(this.sessionId);
    }
    listSessions() {
        return this.inSession(() => this.store?.list() ?? []);
    }
    async rename(title) {
        return this.inSession(() => this.store?.updateSessionTitle(this.sessionId, title));
    }
    async setMode(mode) {
        return this.inSession(async () => {
            this.mode = mode;
            await this.store?.updateMode(this.sessionId, mode);
        });
    }
    steer(note) {
        this.queue.push('steer', note);
    }
    cancel() {
        this.abort?.abort();
    }
    close() {
        if (this.loopTimer)
            clearInterval(this.loopTimer);
        this.loopTimer = undefined;
        this.cancel();
    }
    async continueTurn() {
        if (this.lastExit !== 'budget') {
            throw new Error('NotRun: continue is only available after a budget exit');
        }
        return this.send(exports.CONTINUE_TURN_PROMPT);
    }
    async send(text, sendOpts = {}) {
        return this.inSession(() => this.sendInSession(text, sendOpts));
    }
    async sendInSession(text, sendOpts = {}) {
        if (!this.store || !this.llm)
            await this.openInSession();
        const slash = (0, slashCommands_1.parseSlashInput)(text);
        if (slash) {
            const handled = await this.dispatchSlash(slash.command, slash.args);
            if (handled !== undefined)
                return handled;
        }
        if (this.running) {
            this.queue.push('followup', text, undefined, this.mode);
            return {
                reply: 'Queued until the current turn finishes.',
                loopExit: 'done',
                sessionId: this.sessionId,
                continueAvailable: false,
            };
        }
        return this.runTurn(text, sendOpts);
    }
    historyForLlm() {
        const session = this.store?.get(this.sessionId);
        if (!session)
            return [];
        return session.messages.map(m => ({
            role: m.role,
            content: m.llmContent || m.content,
        }));
    }
    resolveAttachments(raw) {
        if (!raw?.length)
            return [];
        return raw.map(item => (typeof item === 'string' ? (0, attachments_1.attachmentFromPath)(this.workspace, item) : item));
    }
    async runTurn(text, sendOpts) {
        const llm = this.llm;
        const store = this.store;
        const mentions = (0, mentions_1.parseMentions)(text);
        const attached = this.resolveAttachments(sendOpts.attachments);
        const turn = (0, attachments_1.composeUserTurn)(text, attached);
        let agentTask = turn.agentTask;
        if (mentions.length) {
            agentTask = `${agentTask}\n\n[Mention instructions]\n${mentions.map(m => `- ${m.instruction}`).join('\n')}`;
        }
        await store.appendMessage(this.sessionId, 'user', turn.bubble, {
            attachments: turn.chips,
            llmContent: turn.llmContent,
        });
        this.running = true;
        this.abort = new AbortController();
        (0, hostHooks_1.setHostHooks)({
            onApproval: this.opts.onApproval,
            onAskUser: this.opts.onAskUser,
            onNotify: this.opts.onNotify,
        });
        (0, approvalDialog_1.setUnattendedApprovals)(!this.opts.onApproval);
        const vscode = loadVscodeRuntime();
        const output = vscode.window.createOutputChannel('CodeForge Harness');
        const bridge = new vscodeBridge_1.VSCodeAIBridge(output);
        bridge.setFallbackWorkspaceRoot(this.workspace);
        const modelProfile = (0, modelProfile_1.resolveProfileForRun)(llm.serverId || 'default', llm.model, llm.sampling);
        const exitBox = { value: 'done' };
        let reply = '';
        try {
            const agentOpts = {
                modelProfile,
                bridge,
                provider: llm.provider || 'openai',
                apiKey: llm.apiKey || '',
                model: llm.model,
                baseUrl: llm.baseUrl.replace(/\/$/, ''),
                workspaceRoot: this.workspace,
                task: agentTask,
                images: [...turn.images, ...(sendOpts.images ?? [])],
                history: this.historyForLlm().slice(0, -1),
                cancelled: () => this.abort?.signal.aborted === true,
                abortSignal: this.abort.signal,
                numCtx: llm.numCtx,
                forceJson: llm.forceJson,
                sampling: llm.sampling,
                serverId: llm.serverId || 'default',
                sessionStore: store,
                sessionId: this.sessionId,
                sessionTitle: store.get(this.sessionId)?.title,
                turnIndex: Math.max(0, (store.get(this.sessionId)?.messages.filter(m => m.role === 'user').length ?? 1) - 1),
                maxSteps: this.opts.limits?.maxSteps ?? 30,
                hardCap: this.opts.limits?.hardCap ?? 100,
                weakProfile: this.weak,
                forceContractClass: this.weak ? 'weak' : 'strong',
                isolated: false,
                humanInLoop: true,
                askMode: this.mode === 'ask',
                exploreOnly: this.mode === 'explore',
                planMode: this.mode === 'plan',
                drainSteering: () => this.queue.drainSteering(),
                onStreamingText: textSoFar => this.opts.onStreamingText?.(textSoFar),
                onActivity: ev => this.opts.onActivity?.(ev),
                onStatus: textStatus => this.opts.onStatus?.(textStatus),
                onLoopExit: exit => {
                    exitBox.value = exit;
                    this.opts.onLoopExit?.(exit);
                },
            };
            const kind = this.runKind;
            this.runKind = undefined;
            if (kind === 'review' || kind === 'review-bugbot' || kind === 'review-security') {
                const reviewed = await (0, reviewPipeline_1.runReviewPipeline)(agentOpts, { forced: true });
                reply = reviewed ?? (await (0, agentLoop_1.runAgentWithTools)(agentOpts));
            }
            else if (this.mode === 'agent') {
                const planned = await (0, orchestratorRun_1.runOrchestrated)(agentOpts, { forced: kind === 'cards' || kind === 'plan-run' });
                reply = planned ?? (await (0, agentLoop_1.runAgentWithTools)(agentOpts));
            }
            else {
                reply = await (0, agentLoop_1.runAgentWithTools)(agentOpts);
            }
            if (this.abort.signal.aborted)
                exitBox.value = 'cancelled';
        }
        catch (err) {
            reply = err instanceof Error ? err.message : String(err);
            exitBox.value = this.abort?.signal.aborted ? 'cancelled' : 'error';
        }
        finally {
            this.running = false;
            (0, approvalDialog_1.setUnattendedApprovals)(false);
            (0, hostHooks_1.clearHostHooks)();
        }
        const loopExit = exitBox.value;
        this.lastExit = loopExit;
        const split = (0, structuredCompaction_1.splitStructuredSummary)(reply);
        await store.appendMessage(this.sessionId, 'assistant', split.prose, { checkpoint: split.checkpoint });
        await store.updateState(this.sessionId, loopExit === 'cancelled' ? 'cancelled' : loopExit === 'done' ? 'completed' : 'failed');
        const follow = this.queue.takeNextAfterTurn();
        if (follow?.text) {
            return this.send(follow.text);
        }
        return {
            reply: split.prose,
            loopExit,
            sessionId: this.sessionId,
            continueAvailable: loopExit === 'budget',
        };
    }
    slashResult(reply) {
        return { reply, loopExit: 'done', sessionId: this.sessionId, continueAvailable: this.continueAvailable, slash: true };
    }
    async dispatchSlash(command, args) {
        switch (command) {
            case 'help':
                return this.slashResult((0, slashCommands_1.formatSlashHelp)());
            case 'clear': {
                const created = await this.store.create({
                    task: 'chat',
                    model: this.llm?.model,
                    serverName: this.llm?.serverId,
                    mode: this.mode,
                });
                this.sessionId = created.id;
                return this.slashResult(`Started chat ${created.id}`);
            }
            case 'ask':
            case 'explore':
            case 'plan':
            case 'agent':
                await this.setMode(command);
                return this.slashResult(`Switched to ${command} mode.`);
            case 'auto':
                await this.setMode('agent');
                await (0, approvalPolicy_1.getApprovalPolicy)().applyPermissionLevel('allowAll');
                return this.slashResult('Allow all enabled for this session (Agent mode).');
            case 'permissions': {
                const next = (0, approvalPolicy_1.getApprovalPolicy)().cyclePermissionLevel((0, approvalPolicy_1.getApprovalPolicy)().getPermissionLevel());
                await (0, approvalPolicy_1.getApprovalPolicy)().applyPermissionLevel(next);
                return this.slashResult(`Permissions: ${next}.`);
            }
            case 'goal': {
                if (!args) {
                    const goal = this.store.get(this.sessionId)?.goal;
                    if (goal?.status === 'open')
                        return this.slashResult(`Active goal: ${goal.text}`);
                    if (goal?.status === 'blocked')
                        return this.slashResult(`Goal blocked: ${goal.text}`);
                    return this.slashResult('No active goal.');
                }
                if (/^done$/i.test(args)) {
                    await this.store.completeGoal(this.sessionId);
                    return this.slashResult('Goal marked done.');
                }
                await this.store.setGoal(this.sessionId, args);
                return this.slashResult(`Goal set: ${args}`);
            }
            case 'rename-chat':
                if (!args)
                    return this.slashResult('Usage: /rename-chat <title>');
                await this.rename(args);
                return this.slashResult(`Chat renamed to: ${args}`);
            case 'shell': {
                const result = await (0, literalShell_1.runLiteralShell)(args, this.workspace);
                return this.slashResult(result.output);
            }
            case 'loop': {
                const parsed = (0, chatLoop_1.parseLoopArgs)(args);
                if ('error' in parsed)
                    return this.slashResult(parsed.error);
                if (parsed.stop) {
                    if (this.loopTimer)
                        clearInterval(this.loopTimer);
                    this.loopTimer = undefined;
                    return this.slashResult('Loop stopped.');
                }
                if (this.loopTimer)
                    clearInterval(this.loopTimer);
                this.loopTimer = setInterval(() => {
                    void this.send(parsed.prompt);
                }, parsed.intervalMs);
                return this.slashResult(`Loop started every ${Math.round((parsed.intervalMs ?? 0) / 1000)}s. /loop stop ends it.`);
            }
            case 'instructions': {
                const vscode = loadVscodeRuntime();
                const output = vscode.window.createOutputChannel('CodeForge Harness');
                const bridge = new vscodeBridge_1.VSCodeAIBridge(output);
                bridge.setFallbackWorkspaceRoot(this.workspace);
                const store = await settingsSdk_1.settingsSdk.open();
                const generated = await (0, projectInstructions_1.generateAgentsMd)({ bridge, store });
                return this.slashResult(generated.created ? `Wrote ${generated.path}` : `${generated.path} already exists.`);
            }
            case 'cards':
            case 'plan-run':
            case 'review':
            case 'review-bugbot':
            case 'review-security': {
                const fallback = command === 'cards'
                    ? 'Implement the cards in docs/ in dependency order.'
                    : command === 'review' || command.startsWith('review-')
                        ? 'Review the code in this workspace and find bugs.'
                        : '';
                const task = args || fallback;
                if (!task)
                    return this.slashResult('Usage: /plan-run <what to build>');
                this.runKind = command;
                if (this.mode === 'ask' || this.mode === 'plan' || this.mode === 'explore')
                    await this.setMode('agent');
                return this.runTurn(task, {});
            }
            case 'worker': {
                const session = this.store.get(this.sessionId);
                const task = (args || session?.task || '').trim();
                if (!task)
                    return this.slashResult('Usage: /worker <task>');
                const handed = (0, handoff_1.handoffSessionToWorker)({
                    extensionPath: (0, hostContext_1.packageRoot)(),
                    workspace: this.workspace,
                    sessionId: this.sessionId,
                    task,
                    serverId: this.llm?.serverId || 'default',
                    apiKey: this.llm?.apiKey,
                    model: this.llm?.model,
                });
                return this.slashResult(handed.ok ? `Worker started (pid ${handed.pid}).` : handed.detail);
            }
            case 'projects': {
                const confirm = /^confirm\s+(\S+)$/i.exec(args);
                if (confirm) {
                    const plan = (0, coordinator_1.readProjectPlan)(this.workspace, confirm[1]);
                    if (!plan)
                        return this.slashResult(`No project plan ${confirm[1]}.`);
                    const next = (0, coordinator_1.confirmPlan)(plan);
                    for (const thread of next.threads) {
                        thread.folder = (0, coordinator_1.createThreadWorktree)(this.workspace, `${next.id}-${thread.id}`);
                    }
                    (0, coordinator_1.writeProjectPlan)(next);
                    const started = await (0, coordinator_1.startConfirmedThreads)(next, 1, (thread, current) => (0, handoff_1.runThreadWorker)({
                        extensionPath: (0, hostContext_1.packageRoot)(),
                        workspace: thread.folder,
                        task: `${current.objective}\n\nThread: ${thread.title}`,
                        serverId: this.llm?.serverId || 'default',
                        apiKey: this.llm?.apiKey,
                        model: this.llm?.model,
                    }));
                    const finished = (0, coordinator_1.finishConfirmedPlan)(started);
                    return this.slashResult([
                        `Confirmed ${finished.plan.threads.length} thread(s).`,
                        finished.oracle.ok ? 'Integrated oracle green.' : finished.oracle.log.trim(),
                    ].join('\n'));
                }
                if (!args)
                    return this.slashResult('Usage: /projects <thread title> | <thread title>');
                const titles = args.split('|').map(part => part.trim()).filter(Boolean);
                const plan = {
                    id: `p${Date.now().toString(36)}`,
                    objective: args,
                    workspace: this.workspace,
                    confirmed: false,
                    threads: (0, coordinator_1.proposeThreads)(args, titles),
                };
                (0, coordinator_1.writeProjectPlan)(plan);
                return this.slashResult(`Proposed ${plan.threads.length} thread(s) as ${plan.id}. Confirm with /projects confirm ${plan.id}.`);
            }
            case 'onboard':
                return this.slashResult([
                    'Onboard:',
                    `Workspace: ${this.workspace}`,
                    `Model: ${this.llm?.model ?? '(settings)'}`,
                    'Send the first task, or /help for slash commands.',
                ].join('\n'));
            default:
                return undefined;
        }
    }
}
exports.ChatSession = ChatSession;
async function openChatSession(opts) {
    const session = new ChatSession(opts);
    await session.open();
    return session;
}
function newSessionId() {
    return (0, crypto_1.randomUUID)();
}
//# sourceMappingURL=chatSession.js.map