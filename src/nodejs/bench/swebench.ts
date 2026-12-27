import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as path from 'path';
import { catalogRunLimits, catalogWeakProfile, loadCatalogLlm, type CatalogLlm } from '../sdk/catalogLlm';
import { packageRoot } from '../sdk/hostContext';
import { collectGitPatch } from '../sdk/gitPatch';
import { runAgent, type HarnessLlm, type LoopExit, type RunAgentResult } from '../sdk/runAgent';

export const VERIFIED_DATASET = 'SWE-bench/SWE-bench_Verified';

export interface SwebenchInstance {
	instance_id: string;
	repo: string;
	base_commit: string;
	problem_statement: string;
	patch?: string;
	test_patch?: string;
	hints_text?: string;
	version?: string;
	difficulty?: string;
	image?: string;
}

export interface SwebenchPrediction {
	instance_id: string;
	model_name_or_path: string;
	model_patch: string;
}

export interface LoadSwebenchOptions {
	dataset?: string;
	instanceId: string;
	instancesFile?: string;
	cacheDir?: string;
}

export interface PrepareSwebenchOptions {
	workDir: string;
	cloneUrl?: string;
}

export interface RunSwebenchOptions {
	instanceId: string;
	dataset?: string;
	instancesFile?: string;
	workDir?: string;
	cloneUrl?: string;
	llm?: HarnessLlm;
	predictionsPath?: string;
	weakProfile?: boolean;
	timeoutMs?: number;
	maxSteps?: number;
	hardCap?: number;
	evaluate?: boolean;
	runId?: string;
}

export interface RunSwebenchResult {
	instance: SwebenchInstance;
	workspace: string;
	task: string;
	prediction: SwebenchPrediction;
	predictionsPath: string;
	loopExit: LoopExit;
	agent: RunAgentResult;
	evaluation?: SwebenchEvaluation;
}

export interface SwebenchEvaluation {
	runId: string;
	resolved: boolean | null;
	reportPath?: string;
	stdout: string;
	stderr: string;
	status: number | null;
}

const REQUIRED_FIELDS: Array<keyof SwebenchInstance> = [
	'instance_id',
	'repo',
	'base_commit',
	'problem_statement',
];

function git(cwd: string, args: string[]): { ok: boolean; stdout: string; stderr: string } {
	const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
	return { ok: r.status === 0, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function gitBare(args: string[], cwd?: string): { ok: boolean; stdout: string; stderr: string } {
	const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
	return { ok: r.status === 0, stdout: r.stdout || '', stderr: r.stderr || '' };
}

export function assertSwebenchInstance(raw: unknown): SwebenchInstance {
	if (!raw || typeof raw !== 'object') {
		throw new Error('NotRun: SWE-bench instance is missing');
	}
	const row = raw as Record<string, unknown>;
	for (const field of REQUIRED_FIELDS) {
		if (typeof row[field] !== 'string' || !String(row[field]).trim()) {
			throw new Error(`NotRun: SWE-bench instance is missing ${field}`);
		}
	}
	return {
		instance_id: String(row.instance_id),
		repo: String(row.repo),
		base_commit: String(row.base_commit),
		problem_statement: String(row.problem_statement),
		patch: typeof row.patch === 'string' ? row.patch : undefined,
		test_patch: typeof row.test_patch === 'string' ? row.test_patch : undefined,
		hints_text: typeof row.hints_text === 'string' ? row.hints_text : undefined,
		version: typeof row.version === 'string' ? row.version : undefined,
		difficulty: typeof row.difficulty === 'string' ? row.difficulty : undefined,
		image: typeof row.image === 'string' ? row.image : undefined,
	};
}

function readInstancesFile(file: string): SwebenchInstance[] {
	if (!fs.existsSync(file)) {
		throw new Error(`NotRun: instances file not found: ${file}`);
	}
	const text = fs.readFileSync(file, 'utf8').trim();
	if (!text) throw new Error(`NotRun: instances file is empty: ${file}`);
	if (text.startsWith('[')) {
		const parsed = JSON.parse(text) as unknown;
		if (!Array.isArray(parsed)) throw new Error(`NotRun: instances file is not an array: ${file}`);
		return parsed.map(assertSwebenchInstance);
	}
	return text
		.split(/\r?\n/)
		.filter(Boolean)
		.map(line => assertSwebenchInstance(JSON.parse(line)));
}

function swebenchPython(): string {
	const win = path.join(packageRoot(), '.venv', 'Scripts', 'python.exe');
	const unix = path.join(packageRoot(), '.venv', 'bin', 'python');
	if (fs.existsSync(win)) return win;
	if (fs.existsSync(unix)) return unix;
	return process.platform === 'win32' ? 'python' : 'python3';
}

function fetchInstanceWithDatasets(dataset: string, instanceId: string): SwebenchInstance {
	const python = swebenchPython();
	const script = [
		'import json, sys',
		'from datasets import load_dataset',
		'dataset, instance_id = sys.argv[1], sys.argv[2]',
		'ds = load_dataset(dataset, split="test")',
		'for row in ds:',
		'    if row["instance_id"] == instance_id:',
		'        print(json.dumps(dict(row), default=str))',
		'        raise SystemExit(0)',
		'raise SystemExit(2)',
	].join('\n');
	const ran = spawnSync(python, ['-c', script, dataset, instanceId], {
		encoding: 'utf8',
		timeout: 120_000,
		maxBuffer: 20 * 1024 * 1024,
	});
	if (ran.status !== 0 || !ran.stdout.trim()) {
		throw new Error(
			`NotRun: could not load ${instanceId} from ${dataset}: ${(ran.stderr || ran.stdout || 'datasets lookup failed').trim()}`
		);
	}
	return assertSwebenchInstance(JSON.parse(ran.stdout));
}

async function fetchVerifiedInstance(dataset: string, instanceId: string): Promise<SwebenchInstance> {
	const where = encodeURIComponent(`"instance_id"='${instanceId.replace(/'/g, "''")}'`);
	const url =
		`https://datasets-server.huggingface.co/filter?dataset=${encodeURIComponent(dataset)}` +
		`&config=default&split=test&where=${where}&offset=0&length=1`;
	try {
		const res = await fetch(url);
		if (res.ok) {
			const body = (await res.json()) as { rows?: Array<{ row?: unknown }> };
			const row = body.rows?.[0]?.row;
			if (row) return assertSwebenchInstance(row);
		}
	} catch {
		/* datasets-server is best-effort; the local datasets package is the fallback */
	}
	return fetchInstanceWithDatasets(dataset, instanceId);
}

export async function loadSwebenchInstance(opts: LoadSwebenchOptions): Promise<SwebenchInstance> {
	const instanceId = opts.instanceId.trim();
	if (!instanceId) throw new Error('NotRun: instance id is empty');
	if (opts.instancesFile) {
		const found = readInstancesFile(opts.instancesFile).find(row => row.instance_id === instanceId);
		if (!found) throw new Error(`NotRun: instance ${instanceId} not found in ${opts.instancesFile}`);
		return found;
	}
	const dataset = opts.dataset?.trim() || VERIFIED_DATASET;
	const localDump = defaultSwebenchDatasetFile(dataset);
	if (fs.existsSync(localDump)) {
		const found = readInstancesFile(localDump).find(row => row.instance_id === instanceId);
		if (!found) throw new Error(`NotRun: instance ${instanceId} not found in ${localDump}`);
		return found;
	}
	const cacheDir = opts.cacheDir;
	const cacheFile = cacheDir ? path.join(cacheDir, `${dataset.replace(/[\\/]/g, '__')}__${instanceId}.json`) : '';
	if (cacheFile && fs.existsSync(cacheFile)) {
		return assertSwebenchInstance(JSON.parse(fs.readFileSync(cacheFile, 'utf8')));
	}
	const instance = await fetchVerifiedInstance(dataset, instanceId);
	if (cacheFile) {
		await fsp.mkdir(path.dirname(cacheFile), { recursive: true });
		await fsp.writeFile(cacheFile, JSON.stringify(instance, null, 2), 'utf8');
	}
	return instance;
}

/** Agent-visible task. Gold patch, test patch, and hidden tests stay out. */
export function buildSwebenchTask(instance: SwebenchInstance): string {
	return [
		'Fix the following GitHub issue in this repository.',
		'',
		`Instance: ${instance.instance_id}`,
		`Repository: ${instance.repo}`,
		`Base commit: ${instance.base_commit}`,
		'',
		'Issue:',
		instance.problem_statement.trim(),
		'',
		'Edit the source so the issue is resolved. Do not change tests. Leave the fix in the working tree.',
	].join('\n');
}

function repoCacheName(repo: string): string {
	return repo.replace(/[\\/]/g, '__');
}

export function defaultSwebenchWorkDir(): string {
	return path.join(packageRoot(), '.cache', 'swebench');
}

export function defaultSwebenchDatasetFile(dataset = VERIFIED_DATASET): string {
	return path.join(defaultSwebenchWorkDir(), 'dataset', `${dataset.replace(/[\\/]/g, '__')}.jsonl`);
}

export function listSwebenchInstances(opts: { dataset?: string; instancesFile?: string } = {}): SwebenchInstance[] {
	const file = opts.instancesFile || defaultSwebenchDatasetFile(opts.dataset?.trim() || VERIFIED_DATASET);
	return readInstancesFile(file);
}

export function downloadSwebenchDataset(opts: { dataset?: string; outFile?: string } = {}): {
	dataset: string;
	path: string;
	instances: number;
} {
	const dataset = opts.dataset?.trim() || VERIFIED_DATASET;
	const outFile = path.resolve(opts.outFile || defaultSwebenchDatasetFile(dataset));
	const python = swebenchPython();
	const script = path.join(packageRoot(), 'scripts', 'download_swebench.py');
	if (!fs.existsSync(script)) {
		throw new Error(`NotRun: missing download script ${script}`);
	}
	const ran = spawnSync(python, [script, dataset, outFile], {
		encoding: 'utf8',
		timeout: 10 * 60 * 1000,
		maxBuffer: 20 * 1024 * 1024,
	});
	if (ran.status !== 0) {
		throw new Error(`NotRun: dataset download failed: ${(ran.stderr || ran.stdout || 'unknown error').trim()}`);
	}
	const rows = readInstancesFile(outFile);
	if (dataset === VERIFIED_DATASET && rows.length !== 500) {
		throw new Error(`NotRun: expected 500 Verified instances, found ${rows.length} in ${outFile}`);
	}
	if (!rows.length) {
		throw new Error(`NotRun: downloaded dataset is empty: ${outFile}`);
	}
	return { dataset, path: outFile, instances: rows.length };
}

export async function prepareSwebenchWorkspace(
	instance: SwebenchInstance,
	opts: PrepareSwebenchOptions
): Promise<string> {
	const workDir = path.resolve(opts.workDir);
	const cacheDir = path.join(workDir, 'repos', repoCacheName(instance.repo));
	const workspace = path.join(workDir, 'instances', instance.instance_id);
	const cloneUrl = opts.cloneUrl?.trim() || `https://github.com/${instance.repo}.git`;

	await fsp.mkdir(path.dirname(cacheDir), { recursive: true });
	if (!fs.existsSync(path.join(cacheDir, '.git'))) {
		await fsp.rm(cacheDir, { recursive: true, force: true });
		const cloned = gitBare(['clone', cloneUrl, cacheDir]);
		if (!cloned.ok) {
			throw new Error(`NotRun: git clone failed for ${cloneUrl}: ${cloned.stderr.trim() || cloned.stdout.trim()}`);
		}
	} else if (!opts.cloneUrl) {
		git(cacheDir, ['fetch', '--tags', 'origin']);
	}
	git(cacheDir, ['config', 'core.autocrlf', 'false']);

	await fsp.rm(workspace, { recursive: true, force: true });
	await fsp.mkdir(path.dirname(workspace), { recursive: true });
	const local = gitBare(['clone', cacheDir, workspace]);
	if (!local.ok) {
		throw new Error(`NotRun: local clone failed for ${instance.instance_id}: ${local.stderr.trim()}`);
	}
	git(workspace, ['config', 'core.autocrlf', 'false']);
	const checked = git(workspace, ['checkout', '--force', instance.base_commit]);
	if (!checked.ok) {
		throw new Error(
			`NotRun: checkout ${instance.base_commit} failed for ${instance.instance_id}: ${checked.stderr.trim()}`
		);
	}
	git(workspace, ['reset', '--hard', instance.base_commit]);
	git(workspace, ['clean', '-fdx']);
	const head = git(workspace, ['rev-parse', 'HEAD']);
	if (!head.ok || head.stdout.trim() !== instance.base_commit) {
		throw new Error(
			`NotRun: workspace HEAD is ${head.stdout.trim() || 'unknown'}, expected ${instance.base_commit}`
		);
	}
	return workspace;
}

export function predictionFromPatch(
	instance: SwebenchInstance,
	model: string,
	patch: string
): SwebenchPrediction {
	return {
		instance_id: instance.instance_id,
		model_name_or_path: model,
		model_patch: patch,
	};
}

export async function writeSwebenchPrediction(
	file: string,
	prediction: SwebenchPrediction
): Promise<void> {
	await fsp.mkdir(path.dirname(file), { recursive: true });
	const normalized = {
		...prediction,
		model_patch: prediction.model_patch.replace(/\r\n/g, '\n'),
	};
	await fsp.writeFile(file, `${JSON.stringify(normalized)}\n`, 'utf8');
}

export function evaluateSwebenchPredictions(opts: {
	dataset: string;
	predictionsPath: string;
	instanceId: string;
	runId: string;
	reportDir: string;
}): SwebenchEvaluation {
	const python = swebenchPython();
	const probe = spawnSync(python, ['-c', 'import swebench'], { encoding: 'utf8' });
	if (probe.status !== 0) {
		throw new Error('NotRun: swebench is not installed. Create .venv and pip install swebench.');
	}
	const docker = spawnSync('docker', ['info'], { encoding: 'utf8' });
	if (docker.status !== 0) {
		throw new Error('NotRun: Docker daemon is not running; official SWE-bench evaluation needs Docker.');
	}
	fs.mkdirSync(opts.reportDir, { recursive: true });
	const evalScript = path.join(packageRoot(), 'scripts', 'swebench_eval.py');
	if (!fs.existsSync(evalScript)) {
		throw new Error(`NotRun: missing evaluator wrapper ${evalScript}`);
	}
	const args = [
		evalScript,
		'--dataset_name',
		opts.dataset,
		'--predictions_path',
		opts.predictionsPath,
		'--instance_ids',
		opts.instanceId,
		'--max_workers',
		'1',
		'--run_id',
		opts.runId,
		'--report_dir',
		opts.reportDir,
	];
	const ran = spawnSync(python, args, {
		encoding: 'utf8',
		cwd: opts.reportDir,
		timeout: 45 * 60 * 1000,
	});
	const reportCandidates = [
		path.join(opts.reportDir, 'logs', 'evaluation', opts.runId, 'results.json'),
		path.join(opts.reportDir, 'logs', 'run_evaluation', opts.runId, 'results.json'),
		path.join(opts.reportDir, `${opts.runId}.json`),
		...fs
			.readdirSync(opts.reportDir)
			.filter(name => name.endsWith(`.${opts.runId}.json`))
			.map(name => path.join(opts.reportDir, name)),
	];
	const reportPath = reportCandidates.find(file => fs.existsSync(file));
	let resolved: boolean | null = null;
	if (reportPath) {
		const report = JSON.parse(fs.readFileSync(reportPath, 'utf8')) as {
			resolved?: string[] | Record<string, unknown>;
			resolved_ids?: string[];
			resolved_instances?: number;
		};
		const ids = Array.isArray(report.resolved)
			? report.resolved
			: report.resolved_ids ||
				(report.resolved && typeof report.resolved === 'object' ? Object.keys(report.resolved) : []);
		resolved = ids.includes(opts.instanceId);
	}
	return {
		runId: opts.runId,
		resolved,
		reportPath,
		stdout: ran.stdout || '',
		stderr: ran.stderr || '',
		status: ran.status,
	};
}

export async function runSwebenchInstance(opts: RunSwebenchOptions): Promise<RunSwebenchResult> {
	const dataset = opts.dataset?.trim() || VERIFIED_DATASET;
	const workDir = path.resolve(opts.workDir || defaultSwebenchWorkDir());
	const instance = await loadSwebenchInstance({
		dataset,
		instanceId: opts.instanceId,
		instancesFile: opts.instancesFile,
		cacheDir: path.join(workDir, 'dataset'),
	});
	const task = buildSwebenchTask(instance);
	if (instance.patch && task.includes(instance.patch.trim())) {
		throw new Error('NotRun: task leaked the gold patch');
	}
	const workspace = await prepareSwebenchWorkspace(instance, {
		workDir,
		cloneUrl: opts.cloneUrl,
	});
	const llm: CatalogLlm | HarnessLlm = opts.llm ?? loadCatalogLlm();
	const limits = catalogRunLimits();
	const agent = await runAgent({
		workspace,
		task,
		llm,
		limits: {
			maxSteps: opts.maxSteps ?? limits.maxSteps,
			hardCap: opts.hardCap ?? limits.hardCap,
			timeoutMs: opts.timeoutMs ?? 45 * 60 * 1000,
		},
		weakProfile: opts.weakProfile ?? catalogWeakProfile(),
		mode: 'agent',
		connectMcp: false,
	});
	const scored = collectGitPatch(workspace, { exclude: ['.CodeForge'] });
	if (scored.error) {
		throw new Error(`NotRun: could not collect the SWE-bench patch: ${scored.error}`);
	}
	const prediction = predictionFromPatch(instance, llm.model, scored.patch);
	const predictionsPath =
		opts.predictionsPath || path.join(workDir, 'predictions', `${instance.instance_id}.jsonl`);
	await writeSwebenchPrediction(predictionsPath, prediction);
	const result: RunSwebenchResult = {
		instance,
		workspace,
		task,
		prediction,
		predictionsPath,
		loopExit: agent.loopExit,
		agent,
	};
	if (opts.evaluate) {
		result.evaluation = evaluateSwebenchPredictions({
			dataset,
			predictionsPath,
			instanceId: instance.instance_id,
			runId: opts.runId || `harness-${instance.instance_id}`,
			reportDir: path.join(workDir, 'eval', instance.instance_id),
		});
	}
	return result;
}

export interface SwebenchSuiteRecord {
	instance_id: string;
	loopExit: LoopExit | 'not_run';
	patchBytes: number;
	resolved: boolean | null;
	elapsedMs: number;
	error?: string;
}

export interface RunSwebenchSuiteOptions {
	dataset?: string;
	instancesFile?: string;
	workDir?: string;
	cloneUrl?: string;
	llm?: HarnessLlm;
	weakProfile?: boolean;
	timeoutMs?: number;
	maxSteps?: number;
	hardCap?: number;
	evaluate?: boolean;
	runId?: string;
	resume?: boolean;
	limit?: number;
	cleanWorkspace?: boolean;
	cleanImages?: boolean;
	onProgress?: (record: SwebenchSuiteRecord, done: number, total: number) => void;
}

export interface RunSwebenchSuiteResult {
	dataset: string;
	total: number;
	completed: number;
	resolved: number;
	predictionsPath: string;
	progressPath: string;
	summaryPath: string;
	records: SwebenchSuiteRecord[];
}

function readProgress(file: string): SwebenchSuiteRecord[] {
	if (!fs.existsSync(file)) return [];
	return fs
		.readFileSync(file, 'utf8')
		.split(/\r?\n/)
		.filter(Boolean)
		.map(line => JSON.parse(line) as SwebenchSuiteRecord);
}

function writeSuiteSummary(file: string, result: Omit<RunSwebenchSuiteResult, 'records'>): void {
	fs.writeFileSync(file, JSON.stringify(result, null, 2), 'utf8');
}

function rebuildSuitePredictions(predictionsDir: string, outFile: string, ids: string[]): void {
	const lines: string[] = [];
	for (const id of ids) {
		const file = path.join(predictionsDir, `${id}.jsonl`);
		if (!fs.existsSync(file)) continue;
		const line = fs.readFileSync(file, 'utf8').trim();
		if (line) lines.push(line);
	}
	fs.mkdirSync(path.dirname(outFile), { recursive: true });
	fs.writeFileSync(outFile, lines.length ? `${lines.join('\n')}\n` : '', 'utf8');
}

function removeInstanceImage(image?: string): void {
	if (!image) return;
	spawnSync('docker', ['rmi', '-f', image], { encoding: 'utf8' });
}

export async function runSwebenchSuite(opts: RunSwebenchSuiteOptions = {}): Promise<RunSwebenchSuiteResult> {
	const dataset = opts.dataset?.trim() || VERIFIED_DATASET;
	const workDir = path.resolve(opts.workDir || defaultSwebenchWorkDir());
	const instancesFile = opts.instancesFile || defaultSwebenchDatasetFile(dataset);
	if (!fs.existsSync(instancesFile)) {
		downloadSwebenchDataset({ dataset, outFile: instancesFile });
	}
	let instances = listSwebenchInstances({ dataset, instancesFile });
	if (opts.limit && opts.limit > 0) instances = instances.slice(0, opts.limit);
	if (!instances.length) throw new Error('NotRun: suite has no instances');

	const suiteDir = path.join(workDir, 'suite');
	const progressPath = path.join(suiteDir, 'progress.jsonl');
	const predictionsDir = path.join(workDir, 'predictions');
	const predictionsPath = path.join(suiteDir, 'predictions.jsonl');
	const summaryPath = path.join(suiteDir, 'summary.json');
	await fsp.mkdir(suiteDir, { recursive: true });
	await fsp.mkdir(predictionsDir, { recursive: true });

	const resume = opts.resume !== false;
	const previous = resume ? readProgress(progressPath) : [];
	const done = new Map(previous.map(row => [row.instance_id, row]));
	if (!resume && fs.existsSync(progressPath)) await fsp.rm(progressPath, { force: true });

	const records: SwebenchSuiteRecord[] = [];
	for (const instance of instances) {
		const cached = done.get(instance.instance_id);
		if (cached) {
			records.push(cached);
			opts.onProgress?.(cached, records.length, instances.length);
			continue;
		}
		const started = Date.now();
		let record: SwebenchSuiteRecord;
		try {
			const result = await runSwebenchInstance({
				instanceId: instance.instance_id,
				dataset,
				instancesFile,
				workDir,
				cloneUrl: opts.cloneUrl,
				llm: opts.llm,
				predictionsPath: path.join(predictionsDir, `${instance.instance_id}.jsonl`),
				weakProfile: opts.weakProfile,
				timeoutMs: opts.timeoutMs,
				maxSteps: opts.maxSteps,
				hardCap: opts.hardCap,
				evaluate: opts.evaluate,
				runId: `${opts.runId || 'harness-verified'}-${instance.instance_id}`,
			});
			record = {
				instance_id: instance.instance_id,
				loopExit: result.loopExit,
				patchBytes: result.prediction.model_patch.length,
				resolved: result.evaluation ? result.evaluation.resolved : null,
				elapsedMs: result.agent.elapsedMs,
			};
			if (opts.cleanWorkspace !== false) {
				await fsp.rm(result.workspace, { recursive: true, force: true }).catch(() => undefined);
			}
			if (opts.evaluate && opts.cleanImages !== false) {
				removeInstanceImage(instance.image);
			}
		} catch (err) {
			record = {
				instance_id: instance.instance_id,
				loopExit: 'not_run',
				patchBytes: 0,
				resolved: false,
				elapsedMs: Date.now() - started,
				error: err instanceof Error ? err.message : String(err),
			};
		}
		records.push(record);
		await fsp.appendFile(progressPath, `${JSON.stringify(record)}\n`, 'utf8');
		rebuildSuitePredictions(
			predictionsDir,
			predictionsPath,
			records.map(row => row.instance_id)
		);
		const snapshot = {
			dataset,
			total: instances.length,
			completed: records.length,
			resolved: records.filter(row => row.resolved === true).length,
			predictionsPath,
			progressPath,
			summaryPath,
		};
		writeSuiteSummary(summaryPath, snapshot);
		opts.onProgress?.(record, records.length, instances.length);
	}

	rebuildSuitePredictions(
		predictionsDir,
		predictionsPath,
		records.map(row => row.instance_id)
	);
	const result = {
		dataset,
		total: instances.length,
		completed: records.length,
		resolved: records.filter(row => row.resolved === true).length,
		predictionsPath,
		progressPath,
		summaryPath,
		records,
	};
	writeSuiteSummary(summaryPath, result);
	return result;
}
