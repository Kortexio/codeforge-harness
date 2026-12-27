import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { createHarnessServer } from '../src/nodejs/sdk/httpServer';
import { runAgent } from '../src/nodejs/sdk/runAgent';
import {
	callTool,
	installDispatchModel,
	installScriptedModel,
	reply,
	uninstallScriptedModel,
} from './scriptedModel';

function git(cwd: string, args: string[]): void {
	const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
	if (r.status !== 0) {
		throw new Error(`git ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
	}
}

async function makeWorkspace(): Promise<string> {
	const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-harness-ws-'));
	await fs.promises.writeFile(path.join(dir, 'hello.txt'), 'Hello, World!\n', 'utf8');
	git(dir, ['init']);
	git(dir, ['config', 'user.email', 'harness@example.test']);
	git(dir, ['config', 'user.name', 'Harness Test']);
	git(dir, ['add', '.']);
	git(dir, ['commit', '-m', 'init']);
	return dir;
}

describe('extracted harness SDK', () => {
	afterEach(() => {
		uninstallScriptedModel();
	});

	it('resolves vscode to the Node runtime, not an editor install', () => {
		const resolved = require.resolve('vscode');
		expect(resolved.replace(/\\/g, '/')).toContain('/packages/vscode/');
		const vscode = require('vscode') as { __setWorkspace?: unknown; window?: unknown };
		expect(typeof vscode.__setWorkspace).toBe('function');
		expect(vscode.window).toBeDefined();
	});

	it('refuses a missing workspace instead of inventing a result', async () => {
		await expect(
			runAgent({
				workspace: path.join(os.tmpdir(), 'cf-harness-missing-workspace'),
				task: 'do something',
				llm: { baseUrl: 'http://127.0.0.1:9/v1', model: 'scripted-model', apiKey: 'test' },
			})
		).rejects.toThrow(/workspace not found/);
	});

	it('writes a real file through the copied loop and returns that change in the patch', async () => {
		const workspace = await makeWorkspace();
		installScriptedModel([
			callTool('write', { path: 'out.txt', content: 'from harness\n' }),
			reply('wrote out.txt'),
		]);
		const profileHome = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-harness-profile-'));
		const result = await runAgent({
			workspace,
			task: 'Write out.txt with the text from harness.',
			llm: { baseUrl: 'http://127.0.0.1:9/v1', model: 'scripted-model', apiKey: 'test' },
			limits: { maxSteps: 8, hardCap: 16 },
			profileHome,
			connectMcp: false,
		});
		const written = path.join(workspace, 'out.txt');
		expect(fs.existsSync(written)).toBe(true);
		expect(fs.readFileSync(written, 'utf8')).toBe('from harness\n');
		expect(result.patch).toContain('out.txt');
		expect(result.patch).toContain('from harness');
		expect(result.toolLog.some(line => /write/i.test(line))).toBe(true);
		expect(result.loopExit).not.toBe('error');
	}, 60_000);

	it('HTTP POST /v1/runs executes the same loop and GET returns the patch', async () => {
		const workspace = await makeWorkspace();
		installScriptedModel([
			callTool('write', { path: 'api.txt', content: 'from api\n' }),
			reply('wrote api.txt'),
		]);
		const server = createHarnessServer();
		await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
		const address = server.address();
		if (!address || typeof address === 'string') throw new Error('server has no port');
		const base = `http://127.0.0.1:${address.port}`;
		try {
			const created = await fetch(`${base}/v1/runs`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					workspace,
					task: 'Write api.txt with the text from api.',
					llm: { baseUrl: 'http://127.0.0.1:9/v1', model: 'scripted-model', apiKey: 'test' },
					limits: { maxSteps: 8, hardCap: 16 },
				}),
			});
			expect(created.status).toBe(202);
			const { id } = (await created.json()) as { id: string };
			let job: { status: string; result?: { patch?: string }; error?: string } | undefined;
			for (let i = 0; i < 60; i++) {
				const poll = await fetch(`${base}/v1/runs/${id}`);
				job = (await poll.json()) as typeof job;
				if (job?.status !== 'running') break;
				await new Promise(r => setTimeout(r, 500));
			}
			expect(job?.status).toBe('done');
			expect(job?.result?.patch).toContain('api.txt');
			expect(fs.readFileSync(path.join(workspace, 'api.txt'), 'utf8')).toBe('from api\n');
		} finally {
			await new Promise<void>((resolve, reject) => server.close(err => (err ? reject(err) : resolve())));
		}
	}, 90_000);

	it('runs multi-card tasks through the same orchestrator as CodeForge chat and headless', async () => {
		const workspace = await makeWorkspace();
		await fs.promises.mkdir(path.join(workspace, 'docs'), { recursive: true });
		await fs.promises.writeFile(
			path.join(workspace, 'docs', 'C01.md'),
			'# C01\n\nDepends on: —\n\nWrite c01.txt\n',
			'utf8'
		);
		await fs.promises.writeFile(
			path.join(workspace, 'docs', 'C02.md'),
			'# C02\n\nDepends on: C01\n\nWrite c02.txt\n',
			'utf8'
		);
		git(workspace, ['add', '.']);
		git(workspace, ['commit', '-m', 'cards']);
		installDispatchModel(body => {
			const messages = (body.messages ?? []) as Array<{ role?: string; content?: unknown }>;
			const text = messages
				.map(m => (typeof m.content === 'string' ? m.content : ''))
				.join('\n');
			const sawTool = messages.some(m => m.role === 'tool');
			if (sawTool) return { content: 'card done', finish_reason: 'stop' };
			if (/Item \d+ of \d+: C01\b/.test(text)) {
				return { content: '', tool_calls: [{ name: 'write', arguments: { path: 'c01.txt', content: 'card-one\n' } }] };
			}
			if (/Item \d+ of \d+: C02\b/.test(text)) {
				return { content: '', tool_calls: [{ name: 'write', arguments: { path: 'c02.txt', content: 'card-two\n' } }] };
			}
			return { content: 'blocked: card id missing from the sub-run prompt', finish_reason: 'stop' };
		});
		const profileHome = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-harness-profile-'));
		const result = await runAgent({
			workspace,
			task: 'Implement cards C01 and C02',
			llm: { baseUrl: 'http://127.0.0.1:9/v1', model: 'scripted-model', apiKey: 'test' },
			limits: { maxSteps: 8, hardCap: 16 },
			profileHome,
			connectMcp: false,
		});
		expect(result.orchestrated).toBe(true);
		expect(result.reply).toMatch(/Progress \(2\/2 done\)/);
		expect(fs.readFileSync(path.join(workspace, 'c01.txt'), 'utf8')).toBe('card-one\n');
		expect(fs.readFileSync(path.join(workspace, 'c02.txt'), 'utf8')).toBe('card-two\n');
		expect(result.loopExit).toBe('done');
	}, 90_000);

	it('loads the model profile from the catalog home and initializes MCP', async () => {
		const workspace = await makeWorkspace();
		const profileHome = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-harness-profile-'));
		installScriptedModel([
			callTool('write', { path: 'profile.txt', content: 'profiled\n' }),
			reply('wrote profile.txt'),
		]);
		const result = await runAgent({
			workspace,
			task: 'Write profile.txt',
			llm: {
				baseUrl: 'http://127.0.0.1:9/v1',
				model: 'scripted-model',
				apiKey: 'test',
				serverId: 'lab',
			},
			limits: { maxSteps: 8, hardCap: 16 },
			profileHome,
			connectMcp: true,
		});
		expect(result.mcpToolCount).toBe(0);
		const { getMcp } = await import('../src/nodejs/mcp/mcpClient');
		expect(getMcp()).toBeDefined();
		const profileFile = path.join(profileHome, 'ai', 'model-profiles', 'lab', 'scripted-model', 'profile.json');
		expect(fs.existsSync(profileFile)).toBe(true);
		expect(result.contractClass).toBe('weak');
		expect(result.modelCallCount).toBeGreaterThanOrEqual(2);
	}, 60_000);
});
