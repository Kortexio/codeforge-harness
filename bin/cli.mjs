#!/usr/bin/env node
/**
 * CLI and HTTP entry for the extracted harness.
 *
 *   node bin/cli.mjs run --workspace <dir> --task <text> --base-url <url> --model <id> [--api-key k]
 *   node bin/cli.mjs chat --workspace <dir> --text <text> [--session id]
 *   node bin/cli.mjs settings
 *   node bin/cli.mjs serve [--host 127.0.0.1] [--port 8787]
 *   node bin/cli.mjs swebench --download
 *   node bin/cli.mjs swebench --list
 *   node bin/cli.mjs swebench --instance pallets__flask-5014 [--eval]
 *   node bin/cli.mjs swebench --all --eval [--limit 10] [--no-resume]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const require = createRequire(import.meta.url);

function parseArgs(argv) {
	const flags = {};
	const rest = [];
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a.startsWith('--')) {
			const key = a.slice(2);
			const next = argv[i + 1];
			if (next && !next.startsWith('--')) {
				flags[key] = next;
				i++;
			} else {
				flags[key] = true;
			}
		} else {
			rest.push(a);
		}
	}
	return { flags, rest };
}

function die(msg, code = 2) {
	console.error(`NotRun: ${msg}`);
	process.exit(code);
}

function loadSdk() {
	const entry = path.join(ROOT, 'out', 'index.js');
	if (!fs.existsSync(entry)) die('harness is not compiled — run: npm run build');
	return require(entry);
}

async function cmdRun(flags) {
	if (!flags.workspace || !flags.task) die('need --workspace and --task');
	if (!flags['base-url'] || !flags.model) die('need --base-url and --model');
	const { runAgent } = loadSdk();
	const result = await runAgent({
		workspace: path.resolve(String(flags.workspace)),
		task: String(flags.task),
		llm: {
			baseUrl: String(flags['base-url']),
			model: String(flags.model),
			apiKey: flags['api-key'] ? String(flags['api-key']) : process.env.CODEFORGE_API_KEY || '',
			provider: flags.provider ? String(flags.provider) : 'openai',
			numCtx: flags.numCtx ? Number(flags.numCtx) : undefined,
			serverId: flags.server ? String(flags.server) : undefined,
		},
		limits: {
			maxSteps: flags.maxSteps ? Number(flags.maxSteps) : undefined,
			hardCap: flags.hardCap ? Number(flags.hardCap) : undefined,
			timeoutMs: flags.timeoutMs ? Number(flags.timeoutMs) : undefined,
		},
		weakProfile: String(flags.weak ?? 'on') !== 'off',
		mode: flags.mode ? String(flags.mode) : 'agent',
		sessionId: flags.session ? String(flags.session) : undefined,
		profileHome: flags.profileHome ? String(flags.profileHome) : undefined,
		codeforgeHome: flags.home ? path.resolve(String(flags.home)) : undefined,
		connectMcp: String(flags.mcp ?? 'on') !== 'off',
	});
	const out = flags.out ? path.resolve(String(flags.out)) : null;
	const json = JSON.stringify(result, null, 2);
	if (out) fs.writeFileSync(out, json);
	console.log(json);
	process.exit(result.loopExit === 'done' ? 0 : 1);
}

async function cmdSwebench(flags) {
	const sdk = loadSdk();
	if (flags.download) {
		const result = sdk.downloadSwebenchDataset({
			dataset: flags.dataset ? String(flags.dataset) : undefined,
			outFile: flags.out ? path.resolve(String(flags.out)) : undefined,
		});
		console.log(JSON.stringify(result, null, 2));
		return;
	}
	if (flags.list) {
		const rows = sdk.listSwebenchInstances({
			dataset: flags.dataset ? String(flags.dataset) : undefined,
			instancesFile: flags['instances-file'] ? String(flags['instances-file']) : undefined,
		});
		console.log(
			JSON.stringify(
				{
					instances: rows.length,
					ids: rows.map(row => row.instance_id),
				},
				null,
				2
			)
		);
		return;
	}
	if (flags.all) {
		const llm =
			flags['base-url'] && flags.model
				? {
						baseUrl: String(flags['base-url']),
						model: String(flags.model),
						apiKey: flags['api-key'] ? String(flags['api-key']) : process.env.CODEFORGE_API_KEY || '',
						provider: flags.provider ? String(flags.provider) : 'openai',
						numCtx: flags.numCtx ? Number(flags.numCtx) : undefined,
						serverId: flags.server ? String(flags.server) : undefined,
					}
				: sdk.loadCatalogLlm({
						serverId: flags.server ? String(flags.server) : undefined,
						model: flags.model ? String(flags.model) : undefined,
					});
		const result = await sdk.runSwebenchSuite({
			dataset: flags.dataset ? String(flags.dataset) : undefined,
			instancesFile: flags['instances-file'] ? String(flags['instances-file']) : undefined,
			workDir: flags['work-dir'] ? String(flags['work-dir']) : undefined,
			llm,
			weakProfile: flags.weak === undefined ? undefined : String(flags.weak) !== 'off',
			timeoutMs: flags.timeoutMs ? Number(flags.timeoutMs) : undefined,
			maxSteps: flags.maxSteps ? Number(flags.maxSteps) : undefined,
			hardCap: flags.hardCap ? Number(flags.hardCap) : undefined,
			evaluate: Boolean(flags.eval),
			runId: flags['run-id'] ? String(flags['run-id']) : 'harness-verified',
			resume: flags['no-resume'] ? false : true,
			limit: flags.limit ? Number(flags.limit) : undefined,
			onProgress: (record, done, total) => {
				console.error(
					`[${done}/${total}] ${record.instance_id} exit=${record.loopExit} patch=${record.patchBytes} resolved=${record.resolved}`
				);
			},
		});
		console.log(
			JSON.stringify(
				{
					dataset: result.dataset,
					total: result.total,
					completed: result.completed,
					resolved: result.resolved,
					predictionsPath: result.predictionsPath,
					progressPath: result.progressPath,
					summaryPath: result.summaryPath,
				},
				null,
				2
			)
		);
		process.exit(result.completed === result.total ? 0 : 1);
	}
	if (!flags.instance) die('need --instance <id>, --all, --download, or --list');
	const { runSwebenchInstance, loadCatalogLlm } = sdk;
	const llm =
		flags['base-url'] && flags.model
			? {
					baseUrl: String(flags['base-url']),
					model: String(flags.model),
					apiKey: flags['api-key'] ? String(flags['api-key']) : process.env.CODEFORGE_API_KEY || '',
					provider: flags.provider ? String(flags.provider) : 'openai',
					numCtx: flags.numCtx ? Number(flags.numCtx) : undefined,
					serverId: flags.server ? String(flags.server) : undefined,
				}
			: loadCatalogLlm({
					serverId: flags.server ? String(flags.server) : undefined,
					model: flags.model ? String(flags.model) : undefined,
				});
	const result = await runSwebenchInstance({
		instanceId: String(flags.instance),
		dataset: flags.dataset ? String(flags.dataset) : undefined,
		instancesFile: flags['instances-file'] ? String(flags['instances-file']) : undefined,
		workDir: flags['work-dir'] ? String(flags['work-dir']) : undefined,
		predictionsPath: flags.out ? path.resolve(String(flags.out)) : undefined,
		llm,
		weakProfile: flags.weak === undefined ? undefined : String(flags.weak) !== 'off',
		timeoutMs: flags.timeoutMs ? Number(flags.timeoutMs) : undefined,
		maxSteps: flags.maxSteps ? Number(flags.maxSteps) : undefined,
		hardCap: flags.hardCap ? Number(flags.hardCap) : undefined,
		evaluate: Boolean(flags.eval),
		runId: flags['run-id'] ? String(flags['run-id']) : undefined,
	});
	const summary = {
		instance_id: result.instance.instance_id,
		dataset: flags.dataset ? String(flags.dataset) : 'SWE-bench/SWE-bench_Verified',
		loopExit: result.loopExit,
		patchBytes: result.prediction.model_patch.length,
		predictionsPath: result.predictionsPath,
		workspace: result.workspace,
		model: result.agent.model,
		elapsedMs: result.agent.elapsedMs,
		evaluation: result.evaluation
			? {
					runId: result.evaluation.runId,
					resolved: result.evaluation.resolved,
					reportPath: result.evaluation.reportPath,
					status: result.evaluation.status,
				}
			: undefined,
	};
	console.log(JSON.stringify(summary, null, 2));
	if (result.evaluation && result.evaluation.status !== 0) {
		if (result.evaluation.stderr) console.error(result.evaluation.stderr);
		if (result.evaluation.stdout) console.error(result.evaluation.stdout);
	}
	if (result.evaluation && result.evaluation.resolved !== true) process.exit(1);
	process.exit(result.loopExit === 'done' ? 0 : 1);
}

async function cmdRunRequest(requestPath, resultPath) {
	if (!requestPath || !resultPath) die('need request and result paths');
	const request = JSON.parse(fs.readFileSync(requestPath, 'utf8'));
	if (!request.workspace || !request.task) die('need workspace and task');
	if (!request.llm || !request.llm.baseUrl || !request.llm.model) die('need llm.baseUrl and llm.model');
	const llm = { ...request.llm, apiKey: request.llm.apiKey || process.env.CODEFORGE_API_KEY || '' };
	const { runAgent } = loadSdk();
	const result = await runAgent({
		workspace: path.resolve(String(request.workspace)),
		task: String(request.task),
		llm,
		limits: request.limits,
		weakProfile: request.weakProfile !== false,
		mode: request.mode || 'agent',
		sessionId: request.sessionId,
		codeforgeHome: request.codeforgeHome,
		profileHome: request.profileHome,
		hostPolicy: request.hostPolicy || 'managed-services',
		config: request.config,
	});
	fs.writeFileSync(resultPath, JSON.stringify(result));
	process.exit(result.loopExit === 'done' ? 0 : 1);
}

async function cmdChat(flags) {
	if (!flags.workspace || !flags.text) die('need --workspace and --text');
	const { openChatSession } = loadSdk();
	const session = await openChatSession({
		workspace: path.resolve(String(flags.workspace)),
		sessionId: flags.session ? String(flags.session) : undefined,
		codeforgeHome: flags.home ? String(flags.home) : undefined,
		connectMcp: String(flags.mcp ?? 'on') !== 'off',
		llm:
			flags['base-url'] && flags.model
				? {
						baseUrl: String(flags['base-url']),
						model: String(flags.model),
						apiKey: flags['api-key'] ? String(flags['api-key']) : process.env.CODEFORGE_API_KEY || '',
						provider: flags.provider ? String(flags.provider) : 'openai',
						serverId: flags.server ? String(flags.server) : undefined,
					}
				: undefined,
	});
	const result = await session.send(String(flags.text));
	session.close();
	console.log(JSON.stringify(result, null, 2));
	process.exit(result.loopExit === 'done' ? 0 : 1);
}

async function cmdSettings() {
	const { settingsSdk } = loadSdk();
	const state = await settingsSdk.getState();
	console.log(JSON.stringify(state, null, 2));
}

async function cmdServe(flags) {
	const { listenHarnessServer } = loadSdk();
	const host = flags.host ? String(flags.host) : '127.0.0.1';
	const port = flags.port ? Number(flags.port) : 8787;
	await listenHarnessServer({ host, port });
	console.log(`codeforge-harness listening on http://${host}:${port}`);
}

const { flags, rest } = parseArgs(process.argv.slice(2));
const cmd = rest[0] || 'run';
if (cmd === 'serve') {
	cmdServe(flags).catch(err => {
		console.error(err);
		process.exit(1);
	});
} else if (cmd === 'run-request') {
	cmdRunRequest(rest[1], rest[2]).catch(err => {
		console.error(err instanceof Error ? err.message : String(err));
		process.exit(1);
	});
} else if (cmd === 'run') {
	cmdRun(flags).catch(err => {
		console.error(err instanceof Error ? err.message : String(err));
		process.exit(1);
	});
} else if (cmd === 'chat') {
	cmdChat(flags).catch(err => {
		console.error(err instanceof Error ? err.message : String(err));
		process.exit(1);
	});
} else if (cmd === 'settings') {
	cmdSettings().catch(err => {
		console.error(err instanceof Error ? err.message : String(err));
		process.exit(1);
	});
} else if (cmd === 'parity-tools') {
	const { announcedToolNames } = loadSdk();
	if (flags.home) process.env.CODEFORGE_HOME = path.resolve(String(flags.home));
	const names = announcedToolNames({
		mode: flags.mode ? String(flags.mode) : 'agent',
		workspace: flags.workspace ? path.resolve(String(flags.workspace)) : undefined,
		weak: String(flags.weak ?? 'on') !== 'off',
		mcpAvailable: false,
		chatSession: Boolean(flags.chat),
		model: flags.model ? String(flags.model) : '',
	});
	console.log(JSON.stringify(names));
} else if (cmd === 'swebench') {
	cmdSwebench(flags).catch(err => {
		console.error(err instanceof Error ? err.message : String(err));
		process.exit(1);
	});
} else {
	die(`unknown command ${cmd}`);
}
