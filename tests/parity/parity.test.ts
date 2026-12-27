import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { settingsSdk } from '../../src/nodejs/sdk/settingsSdk';
import { closeStateDbForTests, searchSessions } from '../../src/nodejs/storage/stateDb';
import { SessionStore } from '../../src/nodejs/sessions/sessionStore';
import { fakeExtensionContext } from '../../src/nodejs/sdk/hostContext';

const ROOT = path.resolve(__dirname, '..', '..');

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv): string {
	const result = spawnSync(cmd, args, { encoding: 'utf8', env: { ...process.env, ...env }, cwd: ROOT });
	if (result.status !== 0) {
		throw new Error(`${cmd} ${args.join(' ')} failed: ${result.stderr || result.stdout}`);
	}
	return result.stdout;
}

describe('cross-language disk parity', () => {
	let home: string;
	let workspace: string;
	const prevHome = process.env.CODEFORGE_HOME;

	beforeEach(async () => {
		home = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-parity-home-'));
		workspace = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-parity-ws-'));
		process.env.CODEFORGE_HOME = home;
		settingsSdk.reset();
		closeStateDbForTests();
	});

	afterEach(() => {
		closeStateDbForTests();
		settingsSdk.reset();
		if (prevHome === undefined) delete process.env.CODEFORGE_HOME;
		else process.env.CODEFORGE_HOME = prevHome;
	});

	it('reads settings, secrets, and FTS sessions written by Python', async () => {
		const pyPath = path.join(ROOT, 'src', 'python');
		const out = run(
			'python',
			['-m', 'codeforge_harness', 'parity-write', '--home', home, '--workspace', workspace, '--title', 'ParityPythonTitle'],
			{ PYTHONPATH: pyPath, CODEFORGE_HOME: home }
		);
		const written = JSON.parse(out) as { sessionId: string };
		const disk = JSON.parse(fs.readFileSync(path.join(home, 'ai', 'settings.json'), 'utf8')) as {
			servers: Array<{ id: string; apiKey?: string }>;
		};
		expect(disk.servers[0].id).toBe('parity-py');
		expect(disk.servers[0].apiKey).toBeUndefined();
		expect(fs.readFileSync(path.join(home, 'ai', 'settings.json'), 'utf8')).not.toContain('parity-python-key');
		settingsSdk.reset();
		await settingsSdk.open();
		expect(settingsSdk.activeLlm().apiKey).toBe('parity-python-key');
		closeStateDbForTests();
		const hits = searchSessions('ParityPythonTitle', workspace);
		expect(hits.some(hit => hit.sessionId === written.sessionId)).toBe(true);
	});

	it('reads settings, secrets, and FTS sessions written by .NET', async () => {
		const dll = path.join(ROOT, 'src', 'dotnet', 'bin', 'Debug', 'net8.0', 'Kortexio.CodeForge.Harness.dll');
		if (!fs.existsSync(dll)) {
			const build = spawnSync('dotnet', ['build', path.join(ROOT, 'src', 'dotnet', 'Kortexio.CodeForge.Harness.csproj'), '--nologo'], {
				encoding: 'utf8',
				cwd: ROOT,
			});
			if (build.status !== 0) throw new Error(build.stderr || build.stdout);
		}
		const out = run(
			'dotnet',
			['exec', dll, 'parity-write', '--home', home, '--workspace', workspace, '--title', 'ParityDotnetTitle'],
			{ CODEFORGE_HOME: home }
		);
		const written = JSON.parse(out) as { sessionId: string };
		expect(fs.readFileSync(path.join(home, 'ai', 'settings.json'), 'utf8')).not.toContain('parity-dotnet-key');
		settingsSdk.reset();
		await settingsSdk.open();
		expect(settingsSdk.activeLlm().apiKey).toBe('parity-dotnet-key');
		closeStateDbForTests();
		const hits = searchSessions('ParityDotnetTitle', workspace);
		expect(hits.some(hit => hit.sessionId === written.sessionId)).toBe(true);
	});

	it('lets Python FTS-search a session written by Node', async () => {
		const vscode = require('vscode') as { __setWorkspace: (root: string) => void };
		vscode.__setWorkspace(workspace);
		const store = new SessionStore(fakeExtensionContext());
		await store.whenReady();
		const created = await store.create({ task: 'ParityNodeTitle', model: 'parity-model', serverName: 'parity-node' });
		await store.updateSessionTitle(created.id, 'ParityNodeTitle');
		await store.appendMessage(created.id, 'user', 'ParityNodeTitle');
		closeStateDbForTests();
		const pyPath = path.join(ROOT, 'src', 'python');
		const script = `
import json, os
os.environ['CODEFORGE_HOME'] = ${JSON.stringify(home)}
from codeforge_harness.state_db import search_sessions, close_state_db
hits = search_sessions('ParityNodeTitle', ${JSON.stringify(workspace)})
print(json.dumps(hits))
close_state_db()
`;
		const out = run('python', ['-c', script], { PYTHONPATH: pyPath, CODEFORGE_HOME: home });
		const hits = JSON.parse(out) as Array<{ sessionId: string }>;
		expect(hits.some(hit => hit.sessionId === created.id)).toBe(true);
	});

	it('announces the same tool list in Node, Python, and .NET', () => {
		const node = JSON.parse(
			run(process.execPath, [path.join(ROOT, 'bin', 'cli.mjs'), 'parity-tools', '--workspace', workspace, '--mode', 'agent', '--weak', 'on', '--home', home, '--model', 'qwen4-35b'], {
				CODEFORGE_HOME: home,
			})
		) as string[];
		const pyPath = path.join(ROOT, 'src', 'python');
		const python = JSON.parse(
			run('python', ['-m', 'codeforge_harness', 'parity-tools', '--workspace', workspace, '--mode', 'agent', '--weak', 'on', '--home', home], {
				PYTHONPATH: pyPath,
				CODEFORGE_HOME: home,
			})
		) as string[];
		const dll = path.join(ROOT, 'src', 'dotnet', 'bin', 'Debug', 'net8.0', 'Kortexio.CodeForge.Harness.dll');
		if (!fs.existsSync(dll)) {
			const build = spawnSync('dotnet', ['build', path.join(ROOT, 'src', 'dotnet', 'Kortexio.CodeForge.Harness.csproj'), '--nologo'], {
				encoding: 'utf8',
				cwd: ROOT,
			});
			if (build.status !== 0) throw new Error(build.stderr || build.stdout);
		}
		const dotnet = JSON.parse(
			run('dotnet', ['exec', dll, 'parity-tools', '--workspace', workspace, '--mode', 'agent', '--weak', 'on', '--home', home, '--model', 'qwen4-35b'], {
				CODEFORGE_HOME: home,
			})
		) as string[];
		expect(python).toEqual(node);
		expect(dotnet).toEqual(node);
		expect(node).toContain('read');
		expect(node).toContain('browser_navigate');
		expect(node).not.toContain('apply_patch');
		expect(node).not.toContain('delegate_task');
	});
});
