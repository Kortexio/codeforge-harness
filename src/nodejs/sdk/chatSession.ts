/**
 * Headless chat host: session, modes, attachments, slash, streaming, steering.
 * Same agent path as CodeForge chat Agent mode, without the webview.
 */

import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { SessionStore, type SessionChatMode, type ChatSession as StoredSession } from '../sessions/sessionStore';
import { SteeringQueue } from '../agent/steeringQueue';
import { parseLoopArgs } from '../agent/chatLoop';
import { runLiteralShell } from '../agent/literalShell';
import { runAgentWithTools, type AgentLoopOptions } from '../agent/agentLoop';
import { runOrchestrated } from '../agent/orchestratorRun';
import { runReviewPipeline } from '../agent/reviewPipeline';
import { resolveProfileForRun } from '../agent/modelProfile';
import { VSCodeAIBridge } from '../bridge/vscodeBridge';
import { initApprovalPolicy, getApprovalPolicy } from '../policy/approvalPolicy';
import { initGovernanceStore } from '../governance/governanceStore';
import { initTrace } from '../storage/traceService';
import { getSkillsRules } from '../skills/skillsRulesLoader';
import { initProjectWiki } from '../memory/projectWiki';
import { NativeWikiMemoryProvider, registerNativeMemoryScopes, setMemoryProvider } from '../memory';
import { ensureHomeLayout } from '../storage/paths';
import { runWithSession, type SessionContext } from '../storage/sessionContext';
import { setUnattendedApprovals } from '../ui/approvalDialog';
import { generateAgentsMd } from '../agent/projectInstructions';
import { writeAiPrefs } from '../settings/agentPrefs';
import { splitStructuredSummary } from '../agent/structuredCompaction';
import { handoffSessionToWorker, runThreadWorker } from '../worker/handoff';
import {
	confirmPlan,
	createThreadWorktree,
	finishConfirmedPlan,
	proposeThreads,
	readProjectPlan,
	startConfirmedThreads,
	writeProjectPlan,
	type ProjectPlan,
} from '../projects/coordinator';
import { initMcp } from '../mcp/mcpClient';
import {
	catalogHomeDir,
	defaultHarnessConfig,
	fakeExtensionContext,
	packageRoot,
} from './hostContext';
import { settingsSdk } from './settingsSdk';
import { attachmentFromPath, composeUserTurn, type PendingAttachment } from './attachments';
import { parseMentions } from './mentions';
import { formatSlashHelp, parseSlashInput } from './slashCommands';
import { clearHostHooks, setHostHooks, type ApprovalDecision, type ApprovalRequest, type AskUserRequest } from './hostHooks';
import type { HarnessLlm, HarnessMode, LoopExit } from './runAgent';

export const CONTINUE_TURN_PROMPT =
	'Continue the unfinished work from the previous turn. Pick up from the last tool results and remaining plan items.';

type VscodeRuntime = typeof import('vscode') & {
	__setWorkspace: (root: string) => void;
	__setConfig: (cfg: Record<string, unknown>) => void;
	__setDiagnostics: (map: Map<string, unknown>) => void;
};

function loadVscodeRuntime(): VscodeRuntime {
	// eslint-disable-next-line @typescript-eslint/no-require-imports
	return require('vscode') as VscodeRuntime;
}

export interface ChatSessionOptions {
	workspace: string;
	llm?: HarnessLlm;
	codeforgeHome?: string;
	sessionId?: string;
	mode?: HarnessMode;
	weakProfile?: boolean;
	connectMcp?: boolean;
	limits?: { maxSteps?: number; hardCap?: number };
	onStreamingText?: (text: string) => void;
	onActivity?: (ev: { kind?: string; label?: string; detail?: string; toolStatus?: string }) => void;
	onStatus?: (text: string) => void;
	onLoopExit?: (exit: LoopExit) => void;
	onApproval?: (request: ApprovalRequest) => Promise<ApprovalDecision> | ApprovalDecision;
	onAskUser?: (request: AskUserRequest) => Promise<string | undefined> | string | undefined;
	onNotify?: (input: { title: string; message: string; level: string }) => Promise<void> | void;
}

export interface ChatSendOptions {
	attachments?: Array<PendingAttachment | string>;
	images?: Array<{ mime: string; dataUrl: string; label?: string }>;
}

export interface ChatTurnResult {
	reply: string;
	loopExit: LoopExit;
	sessionId: string;
	continueAvailable: boolean;
	slash?: boolean;
}

export class ChatSession {
	readonly workspace: string;
	readonly home: string;
	private llm: HarnessLlm | undefined;
	private mode: SessionChatMode;
	private weak: boolean;
	private connectMcp: boolean;
	private store: SessionStore | undefined;
	private sessionId = '';
	private queue = new SteeringQueue();
	private abort: AbortController | undefined;
	private running = false;
	private lastExit: LoopExit = 'done';
	private loopTimer: ReturnType<typeof setInterval> | undefined;
	private runKind: 'cards' | 'plan-run' | 'review' | 'review-bugbot' | 'review-security' | undefined;
	private opts: ChatSessionOptions;
	private runtime: SessionContext;

	constructor(opts: ChatSessionOptions) {
		this.opts = opts;
		this.workspace = path.resolve(opts.workspace);
		this.home = opts.codeforgeHome?.trim() || catalogHomeDir();
		this.llm = opts.llm;
		this.mode = opts.mode ?? 'agent';
		this.weak = opts.weakProfile !== false;
		this.connectMcp = opts.connectMcp ?? !process.env.JEST_WORKER_ID;
		if (opts.sessionId) this.sessionId = opts.sessionId;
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

	private inSession<T>(fn: () => T): T {
		this.runtime.sessionId = this.sessionId;
		this.runtime.workspace = this.workspace;
		this.runtime.home = this.home;
		return runWithSession(this.runtime, fn);
	}

	get id(): string {
		return this.sessionId;
	}

	get currentMode(): SessionChatMode {
		return this.mode;
	}

	get continueAvailable(): boolean {
		return this.lastExit === 'budget';
	}

	async open(): Promise<StoredSession> {
		return this.inSession(() => this.openInSession());
	}

	private async openInSession(): Promise<StoredSession> {
		if (!fs.existsSync(this.workspace) || !fs.statSync(this.workspace).isDirectory()) {
			throw new Error(`NotRun: workspace not found: ${this.workspace}`);
		}
		const vscode = loadVscodeRuntime();
		vscode.__setWorkspace(this.workspace);
		vscode.__setConfig(defaultHarnessConfig(this.llm?.numCtx || 32768, this.weak));
		vscode.__setDiagnostics(new Map());
		const ctx = fakeExtensionContext();
		await ensureHomeLayout();
		initApprovalPolicy(ctx);
		initGovernanceStore(ctx);
		const output = vscode.window.createOutputChannel('CodeForge Harness');
		initTrace(output);
		await getSkillsRules().reload(packageRoot());
		await initProjectWiki(this.workspace);
		registerNativeMemoryScopes(this.workspace);
		setMemoryProvider(new NativeWikiMemoryProvider(this.workspace));
		await settingsSdk.open();
		await writeAiPrefs({
			toolGroups: ['web', 'browser', 'computer', 'system', 'interaction', 'git', 'wiki', 'media'],
		});
		if (!this.llm) {
			const active = settingsSdk.activeLlm();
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
			const mcp = initMcp(output);
			const servers = settingsSdk.mcpServers();
			if (servers.length) await mcp.refresh(servers, { force: true });
		} else {
			initMcp(output);
		}
		this.store = new SessionStore(ctx);
		await this.store.whenReady();
		if (this.sessionId) {
			await this.store.ensureSession(this.sessionId, {
				task: 'chat',
				model: this.llm.model,
				serverName: this.llm.serverId,
				mode: this.mode,
			});
		} else {
			const created = await this.store.create({
				task: 'chat',
				model: this.llm.model,
				serverName: this.llm.serverId,
				mode: this.mode,
			});
			this.sessionId = created.id;
			this.runtime.sessionId = this.sessionId;
		}
		return this.store.get(this.sessionId)!;
	}

	listSessions(): StoredSession[] {
		return this.inSession(() => this.store?.list() ?? []);
	}

	async rename(title: string): Promise<StoredSession | undefined> {
		return this.inSession(() => this.store?.updateSessionTitle(this.sessionId, title));
	}

	async setMode(mode: SessionChatMode): Promise<void> {
		return this.inSession(async () => {
			this.mode = mode;
			await this.store?.updateMode(this.sessionId, mode);
		});
	}

	steer(note: string): void {
		this.queue.push('steer', note);
	}

	cancel(): void {
		this.abort?.abort();
	}

	close(): void {
		if (this.loopTimer) clearInterval(this.loopTimer);
		this.loopTimer = undefined;
		this.cancel();
	}

	async continueTurn(): Promise<ChatTurnResult> {
		if (this.lastExit !== 'budget') {
			throw new Error('NotRun: continue is only available after a budget exit');
		}
		return this.send(CONTINUE_TURN_PROMPT);
	}

	async send(text: string, sendOpts: ChatSendOptions = {}): Promise<ChatTurnResult> {
		return this.inSession(() => this.sendInSession(text, sendOpts));
	}

	private async sendInSession(text: string, sendOpts: ChatSendOptions = {}): Promise<ChatTurnResult> {
		if (!this.store || !this.llm) await this.openInSession();
		const slash = parseSlashInput(text);
		if (slash) {
			const handled = await this.dispatchSlash(slash.command, slash.args);
			if (handled !== undefined) return handled;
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

	private historyForLlm(): Array<{ role: 'user' | 'assistant'; content: string }> {
		const session = this.store?.get(this.sessionId);
		if (!session) return [];
		return session.messages.map(m => ({
			role: m.role,
			content: m.llmContent || m.content,
		}));
	}

	private resolveAttachments(raw: Array<PendingAttachment | string> | undefined): PendingAttachment[] {
		if (!raw?.length) return [];
		return raw.map(item => (typeof item === 'string' ? attachmentFromPath(this.workspace, item) : item));
	}

	private async runTurn(text: string, sendOpts: ChatSendOptions): Promise<ChatTurnResult> {
		const llm = this.llm!;
		const store = this.store!;
		const mentions = parseMentions(text);
		const attached = this.resolveAttachments(sendOpts.attachments);
		const turn = composeUserTurn(text, attached);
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
		setHostHooks({
			onApproval: this.opts.onApproval,
			onAskUser: this.opts.onAskUser,
			onNotify: this.opts.onNotify,
		});
		setUnattendedApprovals(!this.opts.onApproval);
		const vscode = loadVscodeRuntime();
		const output = vscode.window.createOutputChannel('CodeForge Harness');
		const bridge = new VSCodeAIBridge(output);
		bridge.setFallbackWorkspaceRoot(this.workspace);
		const modelProfile = resolveProfileForRun(llm.serverId || 'default', llm.model, llm.sampling);
		const exitBox: { value: LoopExit } = { value: 'done' };
		let reply = '';
		try {
			const agentOpts: AgentLoopOptions = {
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
				const reviewed = await runReviewPipeline(agentOpts, { forced: true });
				reply = reviewed ?? (await runAgentWithTools(agentOpts));
			} else if (this.mode === 'agent') {
				const planned = await runOrchestrated(agentOpts, { forced: kind === 'cards' || kind === 'plan-run' });
				reply = planned ?? (await runAgentWithTools(agentOpts));
			} else {
				reply = await runAgentWithTools(agentOpts);
			}
			if (this.abort.signal.aborted) exitBox.value = 'cancelled';
		} catch (err) {
			reply = err instanceof Error ? err.message : String(err);
			exitBox.value = this.abort?.signal.aborted ? 'cancelled' : 'error';
		} finally {
			this.running = false;
			setUnattendedApprovals(false);
			clearHostHooks();
		}
		const loopExit = exitBox.value;
		this.lastExit = loopExit;
		const split = splitStructuredSummary(reply);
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

	private slashResult(reply: string): ChatTurnResult {
		return { reply, loopExit: 'done', sessionId: this.sessionId, continueAvailable: this.continueAvailable, slash: true };
	}

	private async dispatchSlash(command: string, args: string): Promise<ChatTurnResult | undefined> {
		switch (command) {
			case 'help':
				return this.slashResult(formatSlashHelp());
			case 'clear': {
				const created = await this.store!.create({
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
				await getApprovalPolicy().applyPermissionLevel('allowAll');
				return this.slashResult('Allow all enabled for this session (Agent mode).');
			case 'permissions': {
				const next = getApprovalPolicy().cyclePermissionLevel(getApprovalPolicy().getPermissionLevel());
				await getApprovalPolicy().applyPermissionLevel(next);
				return this.slashResult(`Permissions: ${next}.`);
			}
			case 'goal': {
				if (!args) {
					const goal = this.store!.get(this.sessionId)?.goal;
					if (goal?.status === 'open') return this.slashResult(`Active goal: ${goal.text}`);
					if (goal?.status === 'blocked') return this.slashResult(`Goal blocked: ${goal.text}`);
					return this.slashResult('No active goal.');
				}
				if (/^done$/i.test(args)) {
					await this.store!.completeGoal(this.sessionId);
					return this.slashResult('Goal marked done.');
				}
				await this.store!.setGoal(this.sessionId, args);
				return this.slashResult(`Goal set: ${args}`);
			}
			case 'rename-chat':
				if (!args) return this.slashResult('Usage: /rename-chat <title>');
				await this.rename(args);
				return this.slashResult(`Chat renamed to: ${args}`);
			case 'shell': {
				const result = await runLiteralShell(args, this.workspace);
				return this.slashResult(result.output);
			}
			case 'loop': {
				const parsed = parseLoopArgs(args);
				if ('error' in parsed) return this.slashResult(parsed.error);
				if (parsed.stop) {
					if (this.loopTimer) clearInterval(this.loopTimer);
					this.loopTimer = undefined;
					return this.slashResult('Loop stopped.');
				}
				if (this.loopTimer) clearInterval(this.loopTimer);
				this.loopTimer = setInterval(() => {
					void this.send(parsed.prompt!);
				}, parsed.intervalMs);
				return this.slashResult(`Loop started every ${Math.round((parsed.intervalMs ?? 0) / 1000)}s. /loop stop ends it.`);
			}
			case 'instructions': {
				const vscode = loadVscodeRuntime();
				const output = vscode.window.createOutputChannel('CodeForge Harness');
				const bridge = new VSCodeAIBridge(output);
				bridge.setFallbackWorkspaceRoot(this.workspace);
				const store = await settingsSdk.open();
				const generated = await generateAgentsMd({ bridge, store });
				return this.slashResult(generated.created ? `Wrote ${generated.path}` : `${generated.path} already exists.`);
			}
			case 'cards':
			case 'plan-run':
			case 'review':
			case 'review-bugbot':
			case 'review-security': {
				const fallback =
					command === 'cards'
						? 'Implement the cards in docs/ in dependency order.'
						: command === 'review' || command.startsWith('review-')
							? 'Review the code in this workspace and find bugs.'
							: '';
				const task = args || fallback;
				if (!task) return this.slashResult('Usage: /plan-run <what to build>');
				this.runKind = command;
				if (this.mode === 'ask' || this.mode === 'plan' || this.mode === 'explore') await this.setMode('agent');
				return this.runTurn(task, {});
			}
			case 'worker': {
				const session = this.store!.get(this.sessionId);
				const task = (args || session?.task || '').trim();
				if (!task) return this.slashResult('Usage: /worker <task>');
				const handed = handoffSessionToWorker({
					extensionPath: packageRoot(),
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
					const plan = readProjectPlan(this.workspace, confirm[1]);
					if (!plan) return this.slashResult(`No project plan ${confirm[1]}.`);
					const next = confirmPlan(plan);
					for (const thread of next.threads) {
						thread.folder = createThreadWorktree(this.workspace, `${next.id}-${thread.id}`);
					}
					writeProjectPlan(next);
					const started = await startConfirmedThreads(next, 1, (thread, current) =>
						runThreadWorker({
							extensionPath: packageRoot(),
							workspace: thread.folder,
							task: `${current.objective}\n\nThread: ${thread.title}`,
							serverId: this.llm?.serverId || 'default',
							apiKey: this.llm?.apiKey,
							model: this.llm?.model,
						})
					);
					const finished = finishConfirmedPlan(started);
					return this.slashResult(
						[
							`Confirmed ${finished.plan.threads.length} thread(s).`,
							finished.oracle.ok ? 'Integrated oracle green.' : finished.oracle.log.trim(),
						].join('\n')
					);
				}
				if (!args) return this.slashResult('Usage: /projects <thread title> | <thread title>');
				const titles = args.split('|').map(part => part.trim()).filter(Boolean);
				const plan: ProjectPlan = {
					id: `p${Date.now().toString(36)}`,
					objective: args,
					workspace: this.workspace,
					confirmed: false,
					threads: proposeThreads(args, titles),
				};
				writeProjectPlan(plan);
				return this.slashResult(`Proposed ${plan.threads.length} thread(s) as ${plan.id}. Confirm with /projects confirm ${plan.id}.`);
			}
			case 'onboard':
				return this.slashResult(
					[
						'Onboard:',
						`Workspace: ${this.workspace}`,
						`Model: ${this.llm?.model ?? '(settings)'}`,
						'Send the first task, or /help for slash commands.',
					].join('\n')
				);
			default:
				return undefined;
		}
	}
}

export async function openChatSession(opts: ChatSessionOptions): Promise<ChatSession> {
	const session = new ChatSession(opts);
	await session.open();
	return session;
}

export function newSessionId(): string {
	return randomUUID();
}
