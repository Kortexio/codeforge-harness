import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
	buildSwebenchTask,
	defaultSwebenchDatasetFile,
	downloadSwebenchDataset,
	listSwebenchInstances,
	loadSwebenchInstance,
	prepareSwebenchWorkspace,
	runSwebenchInstance,
	runSwebenchSuite,
	VERIFIED_DATASET,
} from '../src/nodejs/bench/swebench';
import {
	callTool,
	installDispatchModel,
	installScriptedModel,
	reply,
	uninstallScriptedModel,
} from './scriptedModel';

const GOLD = 'GOLD_PATCH_MUST_NOT_BE_USED_AS_THE_PREDICTION\n';
const TEST_PATCH = 'TEST_PATCH_MUST_STAY_HIDDEN\n';

function git(cwd: string, args: string[]): string {
	const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
	if (r.status !== 0) {
		throw new Error(`git ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
	}
	return (r.stdout || '').trim();
}

async function makeOrigin(): Promise<{ origin: string; base: string; later: string }> {
	const origin = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-swe-origin-'));
	await fs.promises.writeFile(path.join(origin, 'app.py'), 'print("base")\n', 'utf8');
	git(origin, ['init']);
	git(origin, ['config', 'user.email', 'harness@example.test']);
	git(origin, ['config', 'user.name', 'Harness Test']);
	git(origin, ['config', 'core.autocrlf', 'false']);
	git(origin, ['add', '.']);
	git(origin, ['commit', '-m', 'base']);
	const base = git(origin, ['rev-parse', 'HEAD']);
	await fs.promises.writeFile(path.join(origin, 'app.py'), 'print("later")\n', 'utf8');
	git(origin, ['add', '.']);
	git(origin, ['commit', '-m', 'later']);
	const later = git(origin, ['rev-parse', 'HEAD']);
	return { origin, base, later };
}

describe('SWE-bench adapter', () => {
	afterEach(() => {
		uninstallScriptedModel();
	});

	it('refuses an instance that is missing the issue text', async () => {
		await expect(
			loadSwebenchInstance({
				instanceId: 'broken__repo-1',
				instancesFile: path.join(os.tmpdir(), 'cf-swe-missing-instances.json'),
			})
		).rejects.toThrow(/instances file not found/);

		const file = path.join(await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-swe-bad-')), 'rows.json');
		await fs.promises.writeFile(
			file,
			JSON.stringify([{ instance_id: 'broken__repo-1', repo: 'broken/repo', base_commit: 'abc' }]),
			'utf8'
		);
		await expect(loadSwebenchInstance({ instanceId: 'broken__repo-1', instancesFile: file })).rejects.toThrow(
			/missing problem_statement/
		);
	});

	it('builds a task from the issue and keeps the gold patch out of the prompt', () => {
		const task = buildSwebenchTask({
			instance_id: 'pallets__flask-5014',
			repo: 'pallets/flask',
			base_commit: '7ee9ceb71e868944a46e1ff00b506772a53a4f1d',
			problem_statement: 'Require a non-empty name for Blueprints',
			patch: GOLD,
			test_patch: TEST_PATCH,
		});
		expect(task).toContain('Require a non-empty name for Blueprints');
		expect(task).toContain('pallets/flask');
		expect(task).not.toContain(GOLD.trim());
		expect(task).not.toContain(TEST_PATCH.trim());
	});

	it('checks out the instance base commit, not the later tip', async () => {
		const { origin, base, later } = await makeOrigin();
		const workDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-swe-work-'));
		const workspace = await prepareSwebenchWorkspace(
			{
				instance_id: 'local__repo-1',
				repo: 'local/repo',
				base_commit: base,
				problem_statement: 'restore base',
			},
			{ workDir, cloneUrl: origin }
		);
		expect(git(workspace, ['rev-parse', 'HEAD'])).toBe(base);
		expect(git(workspace, ['rev-parse', 'HEAD'])).not.toBe(later);
		expect(fs.readFileSync(path.join(workspace, 'app.py'), 'utf8')).toBe('print("base")\n');
	});

	it('writes the harness git diff as model_patch, never the gold patch', async () => {
		const { origin, base } = await makeOrigin();
		const workDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-swe-run-'));
		const instancesFile = path.join(workDir, 'instances.json');
		await fs.promises.writeFile(
			instancesFile,
			JSON.stringify([
				{
					instance_id: 'local__repo-1',
					repo: 'local/repo',
					base_commit: base,
					problem_statement: 'Write fixed.txt with the text from harness.',
					patch: GOLD,
					test_patch: TEST_PATCH,
				},
			]),
			'utf8'
		);
		installScriptedModel([
			callTool('write', { path: 'fixed.txt', content: 'from harness\n' }),
			reply('wrote fixed.txt'),
		]);
		const profileHome = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-swe-profile-'));
		const prevProfile = process.env.CODEFORGE_MODEL_PROFILE_HOME;
		process.env.CODEFORGE_MODEL_PROFILE_HOME = profileHome;
		try {
			const result = await runSwebenchInstance({
				instanceId: 'local__repo-1',
				instancesFile,
				workDir,
				cloneUrl: origin,
				llm: { baseUrl: 'http://127.0.0.1:9/v1', model: 'scripted-model', apiKey: 'test' },
				weakProfile: true,
				maxSteps: 8,
				hardCap: 16,
				timeoutMs: 60_000,
			});
			expect(result.task).not.toContain(GOLD.trim());
			expect(fs.readFileSync(path.join(result.workspace, 'fixed.txt'), 'utf8')).toBe('from harness\n');
			expect(result.agent.patchError).toBeUndefined();
			expect(result.prediction.model_patch).toContain('fixed.txt');
			expect(result.prediction.model_patch).toContain('from harness');
			expect(result.prediction.model_patch).not.toContain('.CodeForge');
			expect(result.prediction.model_patch).not.toContain(GOLD.trim());
			const line = fs.readFileSync(result.predictionsPath, 'utf8').trim();
			const row = JSON.parse(line) as { instance_id: string; model_patch: string };
			expect(row.instance_id).toBe('local__repo-1');
			expect(row.model_patch).toBe(result.prediction.model_patch);
			expect(row.model_patch).not.toBe(GOLD);
		} finally {
			if (prevProfile === undefined) delete process.env.CODEFORGE_MODEL_PROFILE_HOME;
			else process.env.CODEFORGE_MODEL_PROFILE_HOME = prevProfile;
		}
	}, 90_000);

	it('writes evaluator shell scripts with LF so Linux containers can run them', () => {
		const script = path.join(__dirname, '..', 'scripts', 'swebench_eval.py');
		expect(fs.existsSync(script)).toBe(true);
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-swe-eval-'));
		const target = path.join(dir, 'eval.sh');
		const probe = spawnSync(
			process.platform === 'win32'
				? path.join(__dirname, '..', '.venv', 'Scripts', 'python.exe')
				: path.join(__dirname, '..', '.venv', 'bin', 'python'),
			[
				'-c',
				[
					'import runpy, sys',
					'from pathlib import Path',
					`runpy.run_path(r'''${script}''')`,
					`Path(r'''${target}''').write_text('#!/bin/bash\\nset -uxo pipefail\\n')`,
					`raw = Path(r'''${target}''').read_bytes()`,
					'assert b"\\r\\n" not in raw, raw',
					'assert b"pipefail\\n" in raw, raw',
				].join('; '),
			],
			{ encoding: 'utf8' }
		);
		expect(probe.status).toBe(0);
		expect(fs.readFileSync(target, 'utf8')).toContain('pipefail\n');
		expect(fs.readFileSync(target).includes(Buffer.from('\r\n'))).toBe(false);
	});

	it('runs a local suite, writes harness patches, and resumes without inventing gold', async () => {
		const { origin, base } = await makeOrigin();
		const workDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-swe-suite-'));
		const instancesFile = path.join(workDir, 'instances.jsonl');
		await fs.promises.writeFile(
			instancesFile,
			[
				{
					instance_id: 'local__repo-1',
					repo: 'local/repo',
					base_commit: base,
					problem_statement: 'Write one.txt with the text from harness.',
					patch: GOLD,
					test_patch: TEST_PATCH,
				},
				{
					instance_id: 'local__repo-2',
					repo: 'local/repo',
					base_commit: base,
					problem_statement: 'Write two.txt with the text from harness.',
					patch: GOLD,
					test_patch: TEST_PATCH,
				},
			]
				.map(row => JSON.stringify(row))
				.join('\n') + '\n',
			'utf8'
		);
		installDispatchModel(body => {
			const messages = (body.messages ?? []) as Array<{ role?: string; content?: unknown }>;
			const text = messages.map(m => (typeof m.content === 'string' ? m.content : '')).join('\n');
			const sawTool = messages.some(m => m.role === 'tool');
			if (sawTool) return { content: 'wrote the requested file', finish_reason: 'stop' };
			if (text.includes('local__repo-1')) {
				return { content: '', tool_calls: [{ name: 'write', arguments: { path: 'one.txt', content: 'from harness\n' } }] };
			}
			if (text.includes('local__repo-2')) {
				return { content: '', tool_calls: [{ name: 'write', arguments: { path: 'two.txt', content: 'from harness\n' } }] };
			}
			return { content: 'blocked: instance id missing from the task', finish_reason: 'stop' };
		});
		const first = await runSwebenchSuite({
			instancesFile,
			workDir,
			cloneUrl: origin,
			llm: { baseUrl: 'http://127.0.0.1:9/v1', model: 'scripted-model', apiKey: 'test' },
			weakProfile: true,
			maxSteps: 8,
			hardCap: 16,
			timeoutMs: 60_000,
			evaluate: false,
			resume: false,
			cleanImages: false,
		});
		expect(first.completed).toBe(2);
		expect(first.records.every(row => row.patchBytes > 0)).toBe(true);
		const predLines = fs
			.readFileSync(first.predictionsPath, 'utf8')
			.trim()
			.split(/\r?\n/)
			.map(line => JSON.parse(line) as { instance_id: string; model_patch: string });
		expect(predLines).toHaveLength(2);
		expect(predLines[0].model_patch).toContain('one.txt');
		expect(predLines[1].model_patch).toContain('two.txt');
		expect(predLines.every(row => !row.model_patch.includes(GOLD.trim()))).toBe(true);

		uninstallScriptedModel();
		const resumed = await runSwebenchSuite({
			instancesFile,
			workDir,
			cloneUrl: origin,
			llm: { baseUrl: 'http://127.0.0.1:9/v1', model: 'scripted-model', apiKey: 'test' },
			weakProfile: true,
			evaluate: false,
			resume: true,
			cleanImages: false,
		});
		expect(resumed.completed).toBe(2);
		expect(resumed.records.map(row => row.instance_id)).toEqual(['local__repo-1', 'local__repo-2']);
		expect(fs.readFileSync(resumed.predictionsPath, 'utf8')).toBe(fs.readFileSync(first.predictionsPath, 'utf8'));
	}, 180_000);

	it('downloads the Verified split and lists every local instance', () => {
		const downloaded = downloadSwebenchDataset();
		expect(downloaded.instances).toBe(500);
		expect(fs.existsSync(downloaded.path)).toBe(true);
		const rows = listSwebenchInstances();
		expect(rows).toHaveLength(500);
		expect(rows.some(row => row.instance_id === 'pallets__flask-5014')).toBe(true);
		expect(new Set(rows.map(row => row.instance_id)).size).toBe(500);
		expect(defaultSwebenchDatasetFile()).toBe(downloaded.path);
	}, 180_000);

	it('loads pallets__flask-5014 from the public Verified dataset', async () => {
		const instance = await loadSwebenchInstance({
			dataset: VERIFIED_DATASET,
			instanceId: 'pallets__flask-5014',
		});
		expect(instance.repo).toBe('pallets/flask');
		expect(instance.base_commit).toBe('7ee9ceb71e868944a46e1ff00b506772a53a4f1d');
		expect(VERIFIED_DATASET).toBe('SWE-bench/SWE-bench_Verified');
		expect(instance.problem_statement).toMatch(/Blueprint/i);
		const task = buildSwebenchTask(instance);
		expect(task).toContain(instance.problem_statement.trim().split('\n')[0]);
		if (instance.patch) expect(task).not.toContain(instance.patch.trim());
	}, 90_000);
});
