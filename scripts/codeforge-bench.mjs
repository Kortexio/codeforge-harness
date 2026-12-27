#!/usr/bin/env node
/**
 * Run CodeForge T1–T5 / CS1–CS6 against the Node, Python, and .NET harness SDKs.
 *
 * Scoring stays in CodeForge `benchmarks/bench.mjs` (`setup` + `check`).
 * This runner only prepares the workspace, invokes one SDK, then scores.
 *
 *   node scripts/codeforge-bench.mjs list
 *   node scripts/codeforge-bench.mjs run --lang node --task T1
 *   node scripts/codeforge-bench.mjs suite --lang all
 *   node scripts/codeforge-bench.mjs suite --lang all --base-url http://192.168.1.72:11434/v1 --model qwen4-35b-a3b-gsq-rco-iq3_xxs
 *   node scripts/codeforge-bench.mjs run --lang node --task T1 --skip-agent
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const require = createRequire(import.meta.url);

const ALL_TASKS = [
	'T1-bugfix-subtotal',
	'T2-feature-coupon',
	'T3-nav-vip-rate',
	'T4-refactor-rename',
	'T5-migrate-ledger',
	'CS1-bugfix-subtotal',
	'CS2-feature-coupon',
	'CS3-nav-vip-rate',
	'CS4-scaffold-solution',
	'CS5-review-billing-bugs',
	'CS6-long-router-cards',
];
const LANGS = ['node', 'python', 'dotnet'];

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

function codeforgeRoot() {
	const fromEnv = process.env.CODEFORGE_REPO?.trim();
	if (fromEnv) return path.resolve(fromEnv);
	return path.resolve(ROOT, '..', 'CodeForge');
}

function benchScript() {
	const script = path.join(codeforgeRoot(), 'benchmarks', 'bench.mjs');
	if (!fs.existsSync(script)) die(`CodeForge bench missing: ${script}`);
	return script;
}

function runsRoot() {
	return process.env.CODEFORGE_BENCH_DIR?.trim() || path.join(ROOT, '.cache', 'codeforge-bench', 'runs');
}

function resultsRoot() {
	return (
		process.env.CODEFORGE_BENCH_RESULTS?.trim() || path.join(ROOT, '.cache', 'codeforge-bench', 'results')
	);
}

function benchEnv() {
	return {
		...process.env,
		CODEFORGE_BENCH_DIR: runsRoot(),
		CODEFORGE_BENCH_RESULTS: resultsRoot(),
	};
}

function runBench(args, timeoutMs = 180_000) {
	const r = spawnSync(process.execPath, [benchScript(), ...args], {
		cwd: codeforgeRoot(),
		encoding: 'utf8',
		timeout: timeoutMs,
		env: benchEnv(),
	});
	if (r.error) die(`bench ${args.join(' ')} failed: ${r.error.message}`);
	return r;
}

function catalogSettings() {
	const settingsFile = path.join(os.homedir(), '.CodeForge', 'ai', 'settings.json');
	if (!fs.existsSync(settingsFile)) return { servers: [] };
	return JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
}

function loadCatalog(flags = {}) {
	const entry = path.join(ROOT, 'out', 'index.js');
	if (!fs.existsSync(entry)) die('harness is not compiled — run: npm run build');
	const { loadCatalogLlm } = require(entry);
	const wantedUrl = flags['base-url'] ? String(flags['base-url']).replace(/\/$/, '') : '';
	const wantedModel = flags.model ? String(flags.model) : '';
	let serverId = flags.server ? String(flags.server) : '';
	if (!serverId && wantedUrl) {
		const match = (catalogSettings().servers || []).find(
			s => String(s.baseUrl || '').replace(/\/$/, '') === wantedUrl && s.enabled !== false
		);
		if (match?.id) serverId = match.id;
	}
	const llm = loadCatalogLlm({
		serverId: serverId || undefined,
		model: wantedModel || undefined,
	});
	if (wantedUrl) llm.baseUrl = wantedUrl;
	if (wantedModel) llm.model = wantedModel;
	return llm;
}

function resolveTask(key) {
	const needle = String(key || '').trim();
	if (!needle) die('need --task');
	const hit = ALL_TASKS.find(id => id === needle || id.startsWith(`${needle}-`) || id.split('-')[0] === needle);
	if (!hit) die(`unknown task ${needle}`);
	return hit;
}

function resolveLangs(flag) {
	const raw = String(flag || 'all').trim().toLowerCase();
	if (raw === 'all') return [...LANGS];
	if (!LANGS.includes(raw)) die(`unknown lang ${raw}`);
	return [raw];
}

function newestMeta(taskId, label) {
	const dir = runsRoot();
	if (!fs.existsSync(dir)) die(`no runs in ${dir}`);
	const metas = fs
		.readdirSync(dir)
		.filter(f => f.endsWith('.meta.json'))
		.map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
		.filter(m => m.task === taskId && m.label === label)
		.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
	if (!metas.length) die(`setup produced no meta for ${taskId} ${label}`);
	return metas[0];
}

function setupTask(taskId, label) {
	fs.mkdirSync(runsRoot(), { recursive: true });
	fs.mkdirSync(resultsRoot(), { recursive: true });
	const r = runBench(['setup', taskId, '--label', label, '--quiet']);
	if (r.status !== 0) die(`setup failed:\n${r.stdout}\n${r.stderr}`);
	return newestMeta(taskId, label);
}

function checkRun(name) {
	const r = runBench(['check', name], 300_000);
	process.stdout.write(r.stdout || '');
	if (r.stderr) process.stderr.write(r.stderr);
	const resultFile = path.join(resultsRoot(), `${name}.json`);
	if (!fs.existsSync(resultFile)) {
		return {
			pass: false,
			score: 0,
			notRun: true,
			reason: `check did not write ${resultFile}`,
			checkStatus: r.status,
		};
	}
	return JSON.parse(fs.readFileSync(resultFile, 'utf8'));
}

function pythonBin() {
	return process.env.PYTHON?.trim() || (process.platform === 'win32' ? 'python' : 'python3');
}

function dotnetExe() {
	const exe = path.join(ROOT, 'src', 'dotnet', 'bin', 'Debug', 'net8.0', 'Kortexio.CodeForge.Harness.exe');
	const dll = path.join(ROOT, 'src', 'dotnet', 'bin', 'Debug', 'net8.0', 'Kortexio.CodeForge.Harness.dll');
	if (fs.existsSync(exe)) return { cmd: exe, args: [] };
	if (fs.existsSync(dll)) return { cmd: 'dotnet', args: [dll] };
	die('dotnet harness is not built — run: dotnet build src/dotnet/Kortexio.CodeForge.Harness.csproj');
}

function runSdk(lang, workspace, prompt, home, outFile, llm, limits) {
	const timeoutMs = limits.timeoutMs;
	const env = {
		...process.env,
		CODEFORGE_API_KEY: llm.apiKey || '',
		CODEFORGE_HOME: home,
	};
	if (lang === 'node') {
		const args = [
			path.join(ROOT, 'bin', 'cli.mjs'),
			'run',
			'--workspace',
			workspace,
			'--task',
			prompt,
			'--base-url',
			llm.baseUrl,
			'--model',
			llm.model,
			'--mcp',
			'off',
			'--home',
			home,
			'--profileHome',
			path.join(os.homedir(), '.CodeForge'),
			'--maxSteps',
			String(limits.maxSteps),
			'--hardCap',
			String(limits.hardCap),
			'--timeoutMs',
			String(timeoutMs),
			'--out',
			outFile,
			'--weak',
			'on',
		];
		if (llm.serverId) args.push('--server', llm.serverId);
		if (llm.numCtx) args.push('--numCtx', String(llm.numCtx));
		return spawnSync(process.execPath, args, {
			cwd: ROOT,
			encoding: 'utf8',
			timeout: timeoutMs + 30_000,
			env,
		});
	}
	if (lang === 'python') {
		const args = [
			'-m',
			'codeforge_harness',
			'run',
			'--workspace',
			workspace,
			'--task',
			prompt,
			'--base-url',
			llm.baseUrl,
			'--model',
			llm.model,
			'--home',
			home,
			'--max-steps',
			String(limits.maxSteps),
			'--hard-cap',
			String(limits.hardCap),
			'--out',
			outFile,
			'--weak',
			'on',
		];
		return spawnSync(pythonBin(), args, {
			cwd: ROOT,
			encoding: 'utf8',
			timeout: timeoutMs + 30_000,
			env: {
				...env,
				PYTHONPATH: [path.join(ROOT, 'src', 'python'), process.env.PYTHONPATH || ''].filter(Boolean).join(path.delimiter),
			},
		});
	}
	const built = dotnetExe();
	const args = [
		...built.args,
		'run',
		'--workspace',
		workspace,
		'--task',
		prompt,
		'--base-url',
		llm.baseUrl,
		'--model',
		llm.model,
		'--home',
		home,
		'--max-steps',
		String(limits.maxSteps),
		'--hard-cap',
		String(limits.hardCap),
		'--out',
		outFile,
		'--weak',
		'on',
	];
	return spawnSync(built.cmd, args, {
		cwd: ROOT,
		encoding: 'utf8',
		timeout: timeoutMs + 30_000,
		env,
	});
}

function readAgentResult(outFile, spawnResult) {
	if (fs.existsSync(outFile)) {
		try {
			return JSON.parse(fs.readFileSync(outFile, 'utf8'));
		} catch (err) {
			return { loopExit: 'error', reply: `invalid agent json: ${err instanceof Error ? err.message : String(err)}` };
		}
	}
	const text = `${spawnResult.stdout || ''}\n${spawnResult.stderr || ''}`.trim();
	return {
		loopExit: spawnResult.status === 0 ? 'done' : 'error',
		reply: text.slice(0, 2000) || 'agent produced no result file',
	};
}

async function runOne(lang, taskId, flags) {
	const label = `${lang}-harness`;
	const meta = setupTask(taskId, label);
	const prompt = fs.readFileSync(path.join(runsRoot(), `${meta.name}.prompt.txt`), 'utf8');
	const agentOut = path.join(resultsRoot(), `${meta.name}.agent.json`);
	let agent = { loopExit: 'skipped', reply: 'agent skipped' };
	if (!flags['skip-agent']) {
		const llm = loadCatalog(flags);
		const home = fs.mkdtempSync(path.join(os.tmpdir(), `cf-bench-${lang}-`));
		const limits = {
			maxSteps: Number(flags.maxSteps || 30),
			hardCap: Number(flags.hardCap || 100),
			timeoutMs: Number(flags.timeoutMs || 3_600_000),
		};
		console.log(`SDK ${lang} ${meta.name} model=${llm.model} server=${llm.serverName || llm.serverId || 'catalog'}`);
		const spawned = runSdk(lang, meta.dir, prompt, home, agentOut, llm, limits);
		if (spawned.error) {
			agent = { loopExit: 'error', reply: spawned.error.message };
		} else {
			agent = readAgentResult(agentOut, spawned);
		}
		if (spawned.stderr) process.stderr.write(spawned.stderr);
		const reply = String(agent.reply || '');
		if (/LLM unreachable|ECONNREFUSED|fetch failed/i.test(reply) && (!agent.toolLog || agent.toolLog.length === 0)) {
			die(`LLM unreachable during ${lang} ${taskId}: ${reply.slice(0, 240)}`, 1);
		}
	}
	const scored = checkRun(meta.name);
	const row = {
		lang,
		task: taskId,
		run: meta.name,
		pass: scored.pass === true,
		score: scored.score ?? 0,
		loopExit: agent.loopExit || null,
		hidden: scored.hidden || null,
		visible: scored.visible || null,
		notRun: scored.notRun === true,
		reason: scored.reason || null,
	};
	console.log(
		`${row.pass ? 'PASS' : 'FAIL'} ${lang.padEnd(6)} ${taskId.padEnd(24)} score ${row.score} exit ${row.loopExit}`
	);
	return row;
}

function cmdList() {
	const r = runBench(['list']);
	process.stdout.write(r.stdout || '');
	if (r.status !== 0) {
		process.stderr.write(r.stderr || '');
		process.exit(r.status || 1);
	}
}

async function cmdRun(flags) {
	const langs = resolveLangs(flags.lang || 'node');
	const taskId = resolveTask(flags.task);
	const rows = [];
	for (const lang of langs) {
		rows.push(await runOne(lang, taskId, flags));
	}
	return rows;
}

async function cmdSuite(flags) {
	const langs = resolveLangs(flags.lang || 'all');
	const tasks = flags.tasks
		? String(flags.tasks)
				.split(',')
				.map(s => resolveTask(s.trim()))
		: [...ALL_TASKS];
	const rows = [];
	for (const lang of langs) {
		for (const taskId of tasks) {
			rows.push(await runOne(lang, taskId, flags));
		}
	}
	const summaryFile = path.join(resultsRoot(), `suite-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
	fs.mkdirSync(resultsRoot(), { recursive: true });
	fs.writeFileSync(summaryFile, JSON.stringify({ rows }, null, 2));
	console.log(`summary ${summaryFile}`);
	for (const lang of langs) {
		const subset = rows.filter(r => r.lang === lang);
		const mean = subset.length ? subset.reduce((n, r) => n + r.score, 0) / subset.length : 0;
		const passes = subset.filter(r => r.pass).length;
		console.log(`${lang}: mean ${mean.toFixed(1)} pass ${passes}/${subset.length}`);
	}
	return rows;
}

const { flags, rest } = parseArgs(process.argv.slice(2));
const cmd = rest[0];
if (!cmd) die('need list|run|suite');
if (cmd === 'list') {
	cmdList();
} else if (cmd === 'run') {
	cmdRun(flags).catch(err => die(err instanceof Error ? err.message : String(err), 1));
} else if (cmd === 'suite') {
	cmdSuite(flags).catch(err => die(err instanceof Error ? err.message : String(err), 1));
} else {
	die(`unknown command ${cmd}`);
}
