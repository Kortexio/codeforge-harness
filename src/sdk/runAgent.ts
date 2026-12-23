import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { collectGitPatch } from './gitPatch';
import {
	catalogHomeDir,
	defaultHarnessConfig,
	fakeExtensionContext,
	packageRoot,
	tmpHomePrefix,
} from './hostContext';

export type LoopExit = 'done' | 'stuck' | 'budget' | 'length' | 'cancelled' | 'error';

export type HarnessMode = 'agent' | 'ask' | 'explore' | 'plan';

export interface HarnessSampling {
	temperature?: number;
	top_p?: number;
	top_k?: number;
	presence_penalty?: number;
	repeat_penalty?: number;
}

export interface HarnessLlm {
	baseUrl: string;
	model: string;
	apiKey?: string;
	provider?: string;
	serverId?: string;
	numCtx?: number;
	forceJson?: boolean;
	sampling?: HarnessSampling;
}

export interface RunAgentLimits {
	maxSteps?: number;
	hardCap?: number;
	timeoutMs?: number;
}

export interface RunAgentOptions {
	workspace: string;
	task: string;
	llm: HarnessLlm;
	limits?: RunAgentLimits;
	/** When omitted, a temp CODEFORGE_HOME is created for this run. */
	codeforgeHome?: string;
	/** Disk profiles and telemetry. Default: ~/.CodeForge, same as CodeForge headless. */
	profileHome?: string;
	weakProfile?: boolean;
	mode?: HarnessMode;
	sessionId?: string;
	history?: Array<{ role: 'user' | 'assistant'; content: string }>;
	/** Connect MCP servers from the catalog home. Default true outside Jest. */
	connectMcp?: boolean;
	/** Host overlay applied on top of the default harness config. */
	config?: Record<string, unknown>;
	/**
	 * `managed-services` keeps fullAgentFreedom as tool access only.
	 * Approval and sandbox stay independent. Omitted hosts keep the current defaults.
	 */
	hostPolicy?: 'managed-services';
}

export interface RunAgentResult {
	loopExit: LoopExit;
	reply: string;
	patch: string;
	elapsedMs: number;
	toolLog: string[];
	workspace: string;
	model: string;
	orchestrated: boolean;
	contractClass: 'weak' | 'strong';
	modelCallCount: number;
	tokensIn: number;
	tokensOut: number;
	/** False when any model call omitted usage. A host must not invent a cost in that case. */
	usageReported: boolean;
	protocol: Record<string, number>;
	mcpToolCount: number;
	patchError?: string;
}

type VscodeRuntime = typeof import('vscode') & {
	__setWorkspace: (root: string) => void;
	__setConfig: (cfg: Record<string, unknown>) => void;
	__setDiagnostics: (map: Map<string, unknown>) => void;
};

function loadVscodeRuntime(): VscodeRuntime {
	// The published package resolves `vscode` to packages/vscode, not the editor.
	// eslint-disable-next-line @typescript-eslint/no-require-imports
	return require('vscode') as VscodeRuntime;
}

async function resolveNumCtx(llm: HarnessLlm): Promise<number> {
	const { refreshLlamaSlots, effectiveContextBudget, cachedLlamaSlots } = await import(
		'../agent/llamaSlots'
	);
	const configured = llm.numCtx && llm.numCtx > 0 ? llm.numCtx : 32768;
	try {
		await refreshLlamaSlots({
			serverId: llm.serverId || 'default',
			model: llm.model,
			baseUrl: llm.baseUrl,
			apiKey: llm.apiKey,
			configuredCtx: configured,
		});
	} catch {
		/* probe is best-effort, same as CodeForge headless */
	}
	const caps = cachedLlamaSlots(llm.serverId || 'default', llm.model);
	const probed = effectiveContextBudget(undefined, caps);
	const hard = Number(process.env.CODEFORGE_BENCH_NUM_CTX);
	const fromEnv = Number.isFinite(hard) && hard >= 2048 ? Math.floor(hard) : 0;
	return fromEnv || probed || configured;
}

async function connectCatalogMcp(
	catalogHome: string,
	output: { appendLine(s: string): void }
): Promise<number> {
	const { initMcp, getMcp } = await import('../mcp/mcpClient');
	const { loadCursorMcpJsonFile } = await import('../mcp/mcpJsonFile');
	const mcp = initMcp(output as import('vscode').OutputChannel);
	let servers: Awaited<ReturnType<typeof loadCursorMcpJsonFile>> = [];
	try {
		servers = loadCursorMcpJsonFile(path.join(catalogHome, 'mcp.json'));
	} catch (err) {
		output.appendLine(`MCP catalog skipped: ${err instanceof Error ? err.message : String(err)}`);
	}
	if (servers.length) {
		try {
			await mcp.refresh(servers, { force: true });
		} catch (err) {
			output.appendLine(`MCP refresh failed: ${err instanceof Error ? err.message : String(err)}`);
		}
	}
	return getMcp()?.listTools().length ?? 0;
}

export async function runAgent(opts: RunAgentOptions): Promise<RunAgentResult> {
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
	const prevHome = process.env.CODEFORGE_HOME;
	const prevProfileHome = process.env.CODEFORGE_MODEL_PROFILE_HOME;
	const catalogHome = opts.profileHome?.trim() || catalogHomeDir();
	const ownHome = !opts.codeforgeHome;
	const home = opts.codeforgeHome ?? (await fsp.mkdtemp(tmpHomePrefix()));
	process.env.CODEFORGE_HOME = home;
	process.env.CODEFORGE_MODEL_PROFILE_HOME = catalogHome;

	const weak = opts.weakProfile !== false;
	const mode = opts.mode ?? 'agent';
	const vscode = loadVscodeRuntime();
	const numCtx = await resolveNumCtx(opts.llm);
	vscode.__setWorkspace(workspace);
	const hostConfig = defaultHarnessConfig(numCtx, weak);
	if (opts.hostPolicy === 'managed-services') {
		process.env.CODEFORGE_HOST_POLICY = 'managed-services';
		process.env.CODEFORGE_MCP_READONLY_HINT_TRUST = '0';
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

	const { initApprovalPolicy } = await import('../policy/approvalPolicy');
	const { initGovernanceStore } = await import('../governance/governanceStore');
	const { initTrace } = await import('../storage/traceService');
	const { getSkillsRules } = await import('../skills/skillsRulesLoader');
	const { VSCodeAIBridge } = await import('../bridge/vscodeBridge');
	const { runAgentWithTools } = await import('../agent/agentLoop');
	const { runOrchestrated } = await import('../agent/orchestratorRun');
	const { resolveProfileForRun } = await import('../agent/modelProfile');
	const { createProtocolAggregator, flushRunTelemetry } = await import('../agent/protocolTelemetry');
	const { setUnattendedApprovals } = await import('../ui/approvalDialog');
	const { SessionStore } = await import('../sessions/sessionStore');
	const { initProjectWiki } = await import('../memory/projectWiki');
	const { NativeWikiMemoryProvider, registerNativeMemoryScopes, setMemoryProvider } = await import(
		'../memory'
	);
	const { ensureHomeLayout } = await import('../storage/paths');

	const output = vscode.window.createOutputChannel('CodeForge Harness');
	const ctx = fakeExtensionContext();
	await ensureHomeLayout();
	initApprovalPolicy(ctx);
	initGovernanceStore(ctx);
	initTrace(output);
	await getSkillsRules().reload(packageRoot());
	await initProjectWiki(workspace);
	registerNativeMemoryScopes(workspace);
	setMemoryProvider(new NativeWikiMemoryProvider(workspace));
	setUnattendedApprovals(opts.hostPolicy !== 'managed-services');

	const connectMcp = opts.connectMcp ?? !process.env.JEST_WORKER_ID;
	let mcpToolCount = 0;
	if (connectMcp) {
		mcpToolCount = await connectCatalogMcp(catalogHome, output);
	} else {
		const { initMcp, getMcp } = await import('../mcp/mcpClient');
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
	const activities: Array<{ kind?: string; label?: string; detail?: string; toolStatus?: string }> = [];
	let modelCallCount = 0;
	let tokensIn = 0;
	let tokensOut = 0;
	let usageReported = true;
	let loopExit: LoopExit | undefined;
	let reply = '';
	let orchestrated = false;
	const timeoutMs = opts.limits?.timeoutMs;
	const abort = new AbortController();
	const timer =
		timeoutMs && timeoutMs > 0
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
			forceContractClass: (weak ? 'weak' : 'strong') as 'weak' | 'strong',
			...(weak ? {} : { forceMutationSurface: 'edit-write' as const }),
			isolated: !sessionId,
			humanInLoop: false,
			sampling,
			serverId: opts.llm.serverId || 'default',
			sessionStore: sessionId ? sessions : undefined,
			sessionId: sessionId || null,
			askMode: mode === 'ask',
			exploreOnly: mode === 'explore',
			planMode: mode === 'plan',
			onActivity: (ev: { kind?: string; label?: string; detail?: string; toolStatus?: string }) => {
				activities.push({
					kind: ev.kind,
					label: ev.label,
					detail: ev.detail,
					toolStatus: ev.toolStatus,
				});
				protocolAgg.observe(ev);
			},
			onLoopExit: (exit: LoopExit) => {
				loopExit = exit;
			},
			onModelCall: (call: { tokensIn?: number; tokensOut?: number }) => {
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
			} else {
				reply = await runAgentWithTools(agentOpts);
			}
		} else {
			reply = await runAgentWithTools(agentOpts);
		}
		const planDone = /Progress\s*\((\d+)\/\1\s+done\)/i.exec(String(reply || ''));
		if (planDone && !/\bis blocked\b/i.test(String(reply || ''))) {
			loopExit = 'done';
		} else if (!loopExit) {
			loopExit = 'done';
		}
		if (abort.signal.aborted && loopExit !== 'cancelled') {
			loopExit = 'cancelled';
		}
	} catch (err) {
		reply = err instanceof Error ? err.message : String(err);
		loopExit = abort.signal.aborted ? 'cancelled' : 'error';
	} finally {
		if (timer) clearTimeout(timer);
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
		} catch {
			/* best-effort, same as CodeForge headless */
		}
		if (ownHome) {
			await fsp.rm(home, { recursive: true, force: true }).catch(() => undefined);
		}
		if (prevHome === undefined) delete process.env.CODEFORGE_HOME;
		else process.env.CODEFORGE_HOME = prevHome;
		if (prevProfileHome === undefined) delete process.env.CODEFORGE_MODEL_PROFILE_HOME;
		else process.env.CODEFORGE_MODEL_PROFILE_HOME = prevProfileHome;
	}

	const git = collectGitPatch(workspace);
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

export function defaultHomeDir(): string {
	return process.env.CODEFORGE_HOME?.trim() || path.join(os.homedir(), '.CodeForge');
}
