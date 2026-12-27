import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { openChatSession } from '../../src/nodejs/sdk/chatSession';
import { packageRoot } from '../../src/nodejs/sdk/hostContext';
import { settingsSdk } from '../../src/nodejs/sdk/settingsSdk';
import { createHarnessServer } from '../../src/nodejs/sdk/httpServer';
import { getMcp } from '../../src/nodejs/mcp/mcpClient';
import { searchSessions, closeStateDbForTests } from '../../src/nodejs/storage/stateDb';
import { sessionWikiDir } from '../../src/nodejs/storage/paths';
import {
	callTool,
	installDispatchModel,
	installScriptedModel,
	reply,
	uninstallScriptedModel,
} from '../scriptedModel';

function git(cwd: string, args: string[]): void {
	const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
	if (r.status !== 0) {
		throw new Error(`git ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
	}
}

async function makeWorkspace(): Promise<string> {
	const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-sdk-ws-'));
	await fs.promises.writeFile(path.join(dir, 'hello.txt'), 'Hello, World!\n', 'utf8');
	git(dir, ['init']);
	git(dir, ['config', 'user.email', 'harness@example.test']);
	git(dir, ['config', 'user.name', 'Harness Test']);
	git(dir, ['add', '.']);
	git(dir, ['commit', '-m', 'init']);
	return dir;
}

async function makeHome(): Promise<string> {
	const home = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-sdk-home-'));
	await fs.promises.mkdir(path.join(home, 'ai'), { recursive: true });
	await fs.promises.writeFile(
		path.join(home, 'ai', 'settings.json'),
		JSON.stringify(
			{
				servers: [
					{
						id: 'scripted',
						name: 'Scripted',
						kind: 'openai',
						baseUrl: 'http://127.0.0.1:9/v1',
						models: ['scripted-model'],
						enabled: true,
					},
				],
				activeServerId: 'scripted',
				activeModel: 'scripted-model',
				mcpServers: [],
			},
			null,
			2
		),
		'utf8'
	);
	return home;
}

const llm = {
	baseUrl: 'http://127.0.0.1:9/v1',
	model: 'scripted-model',
	apiKey: 'test',
	provider: 'openai',
	serverId: 'scripted',
};

describe('Node chat and settings SDK', () => {
	let home: string;
	let workspace: string;
	const prevHome = process.env.CODEFORGE_HOME;

	beforeEach(async () => {
		home = await makeHome();
		workspace = await makeWorkspace();
		process.env.CODEFORGE_HOME = home;
		settingsSdk.reset();
		closeStateDbForTests();
	});

	afterEach(() => {
		uninstallScriptedModel();
		closeStateDbForTests();
		settingsSdk.reset();
		if (prevHome === undefined) delete process.env.CODEFORGE_HOME;
		else process.env.CODEFORGE_HOME = prevHome;
	});

	it('round-trips settings and keeps the API key in the disk vault only', async () => {
		await settingsSdk.open();
		await settingsSdk.save({
			servers: [
				{
					id: 'scripted',
					name: 'Scripted',
					kind: 'openai',
					baseUrl: 'http://127.0.0.1:9/v1',
					models: ['scripted-model'],
					enabled: true,
					apiKey: 'vault-secret-key',
				},
			],
			activeServerId: 'scripted',
			activeModel: 'scripted-model',
			mcpServers: [],
		});
		const disk = JSON.parse(fs.readFileSync(path.join(home, 'ai', 'settings.json'), 'utf8')) as {
			servers: Array<{ apiKey?: string }>;
		};
		expect(disk.servers[0].apiKey).toBeUndefined();
		expect(JSON.stringify(disk)).not.toContain('vault-secret-key');
		const secrets = JSON.parse(fs.readFileSync(path.join(home, 'ai', 'secrets.json'), 'utf8')) as {
			servers?: Record<string, { apiKey?: string }>;
		};
		expect(secrets.servers?.scripted?.apiKey).toBe('vault-secret-key');
		settingsSdk.reset();
		await settingsSdk.open();
		expect(settingsSdk.activeLlm().apiKey).toBe('vault-secret-key');
	});

	it('does not treat a VS Code SecretStorage-only key as present', async () => {
		await settingsSdk.open();
		expect(settingsSdk.getSecrets().servers?.scripted?.apiKey).toBeUndefined();
		expect(settingsSdk.activeLlm().apiKey).not.toBe('editor-only-secret');
	});

	it('second send on the same session sees history and keeps a stable home', async () => {
		const seen: string[] = [];
		installDispatchModel(body => {
			seen.push(JSON.stringify(body.messages ?? []));
			if (seen.length === 1) {
				return { content: '', tool_calls: [{ name: 'write', arguments: { path: 'note.txt', content: 'first\n' } }] };
			}
			if (seen.length === 2) return { content: 'wrote note', finish_reason: 'stop' };
			return { content: 'second turn saw history', finish_reason: 'stop' };
		});
		const session = await openChatSession({
			workspace,
			codeforgeHome: home,
			llm,
			connectMcp: false,
		});
		const first = await session.send('Write note.txt with first');
		expect(first.loopExit).not.toBe('error');
		expect(fs.readFileSync(path.join(workspace, 'note.txt'), 'utf8')).toBe('first\n');
		const second = await session.send('What did we write?');
		expect(second.sessionId).toBe(first.sessionId);
		expect(seen.some(blob => blob.includes('Write note.txt with first'))).toBe(true);
		expect(fs.existsSync(home)).toBe(true);
		expect(fs.existsSync(path.join(home, 'ai', 'state.db'))).toBe(true);
		const wiki = sessionWikiDir(session.id);
		expect(wiki.startsWith(path.join(home, 'ai', 'sessions'))).toBe(true);
		session.close();
	}, 60_000);

	it('slash /goal stores the session goal', async () => {
		const session = await openChatSession({ workspace, codeforgeHome: home, llm, connectMcp: false });
		const result = await session.send('/goal ship the SDK');
		expect(result.slash).toBe(true);
		expect(result.reply).toContain('ship the SDK');
		const shown = await session.send('/goal');
		expect(shown.reply).toContain('ship the SDK');
		session.close();
	});

	it('attachments are listed for the model without inventing file contents', async () => {
		let saw = '';
		installDispatchModel(body => {
			saw = JSON.stringify(body.messages ?? []);
			return { content: 'saw attachment', finish_reason: 'stop' };
		});
		const session = await openChatSession({ workspace, codeforgeHome: home, llm, connectMcp: false });
		await session.send('Read the attached file', { attachments: ['hello.txt'] });
		expect(saw).toContain('hello.txt');
		expect(saw).toContain('Call read on this path');
		session.close();
	}, 60_000);

	it('cancel ends the turn as cancelled', async () => {
		installDispatchModel(() => ({
			content: '',
			tool_calls: [{ name: 'read', arguments: { path: 'hello.txt' } }],
		}));
		const session = await openChatSession({
			workspace,
			codeforgeHome: home,
			llm,
			connectMcp: false,
			limits: { maxSteps: 8, hardCap: 8 },
			onActivity: () => session.cancel(),
		});
		const result = await session.send('Keep reading hello.txt');
		expect(result.loopExit).toBe('cancelled');
		session.close();
	}, 60_000);

	it('steer enters the next model round', async () => {
		const rounds: string[] = [];
		installDispatchModel(body => {
			rounds.push(JSON.stringify(body.messages ?? []));
			if (rounds.length === 1) {
				return { content: '', tool_calls: [{ name: 'read', arguments: { path: 'hello.txt' } }] };
			}
			return { content: 'steered', finish_reason: 'stop' };
		});
		const session = await openChatSession({
			workspace,
			codeforgeHome: home,
			llm,
			connectMcp: false,
			onActivity: ev => {
				if (ev.toolStatus === 'done' || /read/i.test(ev.label ?? '')) {
					session.steer('prefer the attached notes');
				}
			},
		});
		await session.send('Read hello.txt');
		expect(rounds.length).toBeGreaterThan(1);
		expect(rounds[rounds.length - 1]).toContain('prefer the attached notes');
		session.close();
	}, 60_000);

	it('budget leaves continue() available', async () => {
		installDispatchModel(() => ({
			content: '',
			tool_calls: [{ name: 'list', arguments: { path: '.' } }],
		}));
		const session = await openChatSession({
			workspace,
			codeforgeHome: home,
			llm,
			connectMcp: false,
			limits: { maxSteps: 1, hardCap: 1 },
		});
		const first = await session.send('Keep listing the workspace');
		expect(first.loopExit).toBe('budget');
		expect(session.continueAvailable).toBe(true);
		installScriptedModel([reply('continued after budget')]);
		const next = await session.continueTurn();
		expect(next.loopExit).not.toBe('error');
		session.close();
	}, 60_000);

	it('ask_user without onAskUser returns NotRun', async () => {
		const outputs: string[] = [];
		installDispatchModel(body => {
			const blob = JSON.stringify(body.messages ?? []);
			outputs.push(blob);
			if (outputs.length === 1) {
				return { content: '', tool_calls: [{ name: 'ask_user', arguments: { question: 'Ship it?' } }] };
			}
			return { content: 'asked', finish_reason: 'stop' };
		});
		const session = await openChatSession({ workspace, codeforgeHome: home, llm, connectMcp: false });
		await session.send('Ask the user before shipping');
		expect(outputs.some(blob => blob.includes('NotRun: ask_user needs an onAskUser host callback'))).toBe(true);
		session.close();
	}, 60_000);

	it('edit refuses a missing old_string', async () => {
		const outputs: string[] = [];
		installDispatchModel(body => {
			outputs.push(JSON.stringify(body.messages ?? []));
			if (outputs.length === 1) {
				return { content: '', tool_calls: [{ name: 'read', arguments: { path: 'hello.txt' } }] };
			}
			if (outputs.length === 2) {
				return {
					content: '',
					tool_calls: [
						{
							name: 'edit',
							arguments: { path: 'hello.txt', old_string: 'this text is not in the file', new_string: 'x' },
						},
					],
				};
			}
			return { content: 'edit failed as expected', finish_reason: 'stop' };
		});
		const session = await openChatSession({ workspace, codeforgeHome: home, llm, connectMcp: false });
		await session.send('Edit hello.txt');
		expect(outputs.some(blob => /old_string was not found/.test(blob))).toBe(true);
		expect(fs.readFileSync(path.join(workspace, 'hello.txt'), 'utf8')).toBe('Hello, World!\n');
		session.close();
	}, 60_000);

	it('ChatSession connects MCP from Settings and ignores a loose mcp.json', async () => {
		await fs.promises.writeFile(
			path.join(home, 'mcp.json'),
			JSON.stringify({
				mcpServers: {
					loose: { command: 'node', args: ['-e', 'process.exit(1)'] },
				},
			}),
			'utf8'
		);
		const session = await openChatSession({
			workspace,
			codeforgeHome: home,
			llm,
			connectMcp: true,
		});
		expect(getMcp()?.listTools().length ?? 0).toBe(0);
		session.close();
	});

	it('FTS search finds a session written to state.db', async () => {
		installScriptedModel([reply('hello from fts')]);
		const session = await openChatSession({ workspace, codeforgeHome: home, llm, connectMcp: false });
		await session.rename('UniqueFtsTitleXYZ');
		await session.send('remember UniqueFtsTitleXYZ');
		const hits = searchSessions('UniqueFtsTitleXYZ', workspace);
		expect(hits.some(hit => hit.sessionId === session.id)).toBe(true);
		session.close();
	}, 60_000);

	it('HTTP session send writes the file the model requested', async () => {
		installScriptedModel([
			callTool('write', { path: 'http.txt', content: 'from http\n' }),
			reply('wrote http.txt'),
		]);
		const server = createHarnessServer();
		await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
		const addr = server.address();
		if (!addr || typeof addr === 'string') throw new Error('no port');
		const base = `http://127.0.0.1:${addr.port}`;
		const created = await fetch(`${base}/v1/sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ workspace, codeforgeHome: home, llm, connectMcp: false }),
		});
		expect(created.status).toBe(201);
		const { id } = (await created.json()) as { id: string };
		const sent = await fetch(`${base}/v1/sessions/${id}/send`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ text: 'Write http.txt' }),
		});
		expect(sent.status).toBe(200);
		expect(fs.readFileSync(path.join(workspace, 'http.txt'), 'utf8')).toBe('from http\n');
		await new Promise<void>((resolve, reject) => server.close(err => (err ? reject(err) : resolve())));
	}, 60_000);

	it('injects the skill catalog on the skill tool and loads the body only when skill is called', async () => {
		await fs.promises.mkdir(path.join(workspace, '.CodeForge', 'skills'), { recursive: true });
		await fs.promises.writeFile(
			path.join(workspace, '.CodeForge', 'skills', 'workspace-marker.md'),
			'---\nname: workspace-marker\ndescription: Workspace skill used by the SDK test.\n---\n\nWORKSPACE_SKILL_BODY_MARKER\n',
			'utf8'
		);
		const rounds: Array<{ tools?: unknown; messages?: unknown }> = [];
		installDispatchModel(body => {
			rounds.push(body);
			if (rounds.length === 1) {
				return { content: '', tool_calls: [{ name: 'skill', arguments: { name: 'workspace-marker' } }] };
			}
			return { content: 'loaded skill', finish_reason: 'stop' };
		});
		const session = await openChatSession({ workspace, codeforgeHome: home, llm, connectMcp: false });
		await session.send('Load the workspace skill');
		const firstTools = JSON.stringify(rounds[0]?.tools ?? []);
		expect(firstTools).toContain('workspace-marker');
		expect(firstTools).toContain('review');
		expect(firstTools).toContain('Available skills:');
		expect(JSON.stringify(rounds[0]?.messages ?? [])).not.toContain('WORKSPACE_SKILL_BODY_MARKER');
		expect(JSON.stringify(rounds[1]?.messages ?? [])).toContain('WORKSPACE_SKILL_BODY_MARKER');
		session.close();
	}, 60_000);

	it('resolves skill review to review, not review-bugbot', async () => {
		const rounds: Array<{ messages?: unknown }> = [];
		installDispatchModel(body => {
			rounds.push(body);
			if (rounds.length === 1) {
				return { content: '', tool_calls: [{ name: 'skill', arguments: { name: 'review' } }] };
			}
			return { content: 'loaded review', finish_reason: 'stop' };
		});
		const session = await openChatSession({ workspace, codeforgeHome: home, llm, connectMcp: false });
		await session.send('Load the review skill');
		const second = JSON.stringify(rounds[1]?.messages ?? []);
		expect(second).toContain('# Skill: review');
		expect(second).toContain('# Review');
		expect(second).not.toContain('# Skill: review-bugbot');
		session.close();
	}, 60_000);

	it('keeps two in-process sessions on separate homes and workspaces', async () => {
		const homeA = await makeHome();
		const homeB = await makeHome();
		const wsA = await makeWorkspace();
		const wsB = await makeWorkspace();
		const decoy = await makeHome();
		process.env.CODEFORGE_HOME = decoy;
		settingsSdk.reset();
		closeStateDbForTests();

		installDispatchModel(body => {
			const messages = (body.messages ?? []) as Array<{ role?: string; content?: unknown }>;
			const user = [...messages].reverse().find(m => m.role === 'user');
			const text = String(user?.content ?? '');
			const tools = messages.filter(m => m.role === 'tool');
			if (text.includes('alpha.txt') && tools.length === 0) {
				return { content: '', tool_calls: [{ name: 'write', arguments: { path: 'alpha.txt', content: 'A\n' } }] };
			}
			if (text.includes('beta.txt') && tools.length === 0) {
				return { content: '', tool_calls: [{ name: 'write', arguments: { path: 'beta.txt', content: 'B\n' } }] };
			}
			return { content: 'wrote file', finish_reason: 'stop' };
		});

		const sessionA = await openChatSession({
			workspace: wsA,
			codeforgeHome: homeA,
			llm,
			connectMcp: false,
		});
		const sessionB = await openChatSession({
			workspace: wsB,
			codeforgeHome: homeB,
			llm,
			connectMcp: false,
		});
		expect(sessionA.id).toBeTruthy();
		expect(sessionB.id).toBeTruthy();
		expect(sessionA.id).not.toBe(sessionB.id);

		const [turnA, turnB] = await Promise.all([
			sessionA.send('Write alpha.txt with A'),
			sessionB.send('Write beta.txt with B'),
		]);
		expect(turnA.loopExit).not.toBe('error');
		expect(turnB.loopExit).not.toBe('error');
		expect(fs.readFileSync(path.join(wsA, 'alpha.txt'), 'utf8')).toBe('A\n');
		expect(fs.readFileSync(path.join(wsB, 'beta.txt'), 'utf8')).toBe('B\n');
		expect(fs.existsSync(path.join(wsA, 'beta.txt'))).toBe(false);
		expect(fs.existsSync(path.join(wsB, 'alpha.txt'))).toBe(false);
		expect(fs.existsSync(path.join(homeA, 'ai', 'state.db'))).toBe(true);
		expect(fs.existsSync(path.join(homeB, 'ai', 'state.db'))).toBe(true);
		expect(fs.existsSync(path.join(decoy, 'ai', 'state.db'))).toBe(false);
		expect(sessionA.listSessions().some(s => s.id === sessionA.id)).toBe(true);
		expect(sessionB.listSessions().some(s => s.id === sessionB.id)).toBe(true);
		expect(sessionA.listSessions().some(s => s.id === sessionB.id)).toBe(false);
		sessionA.close();
		sessionB.close();
	}, 60_000);

	it('ships built-in skills with the package root', () => {
		expect(fs.existsSync(path.join(packageRoot(), 'resources', 'skills', 'review.md'))).toBe(true);
		const packed = spawnSync('npm', ['pack', '--dry-run', '--json'], {
			cwd: packageRoot(),
			encoding: 'utf8',
			shell: true,
		});
		expect(packed.status).toBe(0);
		expect(packed.stdout).toContain('resources/skills/review.md');
	});
});
