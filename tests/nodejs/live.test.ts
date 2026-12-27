import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { openChatSession } from '../../src/nodejs/sdk/chatSession';
import { runAgent } from '../../src/nodejs/sdk/runAgent';
import { settingsSdk } from '../../src/nodejs/sdk/settingsSdk';
import { closeStateDbForTests } from '../../src/nodejs/storage/stateDb';

const LIVE = process.env.CODEFORGE_LIVE === '1';
const BASE = (process.env.CODEFORGE_TEST_BASE_URL || 'https://server.kortexio.io/v1').replace(/\/$/, '');
const MODEL = process.env.CODEFORGE_TEST_MODEL || 'qwen4-35b-a3b-gsq-rco-iq3_xxs';

async function liveKey(): Promise<string> {
	if (process.env.CODEFORGE_API_KEY?.trim()) return process.env.CODEFORGE_API_KEY.trim();
	try {
		await settingsSdk.open();
		return settingsSdk.activeLlm().apiKey;
	} catch {
		return '';
	}
}

async function probe(): Promise<{ ok: true } | { ok: false; reason: string }> {
	const key = await liveKey();
	try {
		const res = await fetch(`${BASE}/models`, {
			headers: key ? { Authorization: `Bearer ${key}` } : {},
		});
		if (res.status === 401 || res.status === 403) {
			return { ok: false, reason: 'NotRun: missing CODEFORGE_API_KEY and SDK vault key' };
		}
		if (!res.ok) return { ok: false, reason: `NotRun: live server HTTP ${res.status}` };
		return { ok: true };
	} catch (err) {
		return { ok: false, reason: `NotRun: live server unreachable (${err instanceof Error ? err.message : String(err)})` };
	}
}

(LIVE ? describe : describe.skip)('Node live SDK against Kortexio', () => {
	it('ChatSession.send writes the requested marker and a second send sees history', async () => {
		const ready = await probe();
		if (!ready.ok) {
			throw new Error(ready.reason);
		}
		const home = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-live-home-'));
		const workspace = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-live-ws-'));
		process.env.CODEFORGE_HOME = home;
		settingsSdk.reset();
		closeStateDbForTests();
		const marker = `LIVE_MARKER_${Date.now()}`;
		const key = await liveKey();
		const session = await openChatSession({
			workspace,
			codeforgeHome: home,
			connectMcp: false,
			llm: { baseUrl: BASE, model: MODEL, apiKey: key, provider: 'openai' },
			limits: { maxSteps: 12, hardCap: 24 },
		});
		const first = await session.send(`Create a file named marker.txt whose entire contents are exactly ${marker}`);
		const written = path.join(workspace, 'marker.txt');
		expect(fs.existsSync(written)).toBe(true);
		expect(fs.readFileSync(written, 'utf8')).toContain(marker);
		const second = await session.send('What marker did you write in the previous turn? Reply with the marker text.');
		expect(second.reply).toContain(marker);
		expect(first.sessionId).toBe(second.sessionId);
		session.close();
	}, 180_000);

	it('runAgent produces a non-empty patch for an edit task', async () => {
		const ready = await probe();
		if (!ready.ok) {
			throw new Error(ready.reason);
		}
		const workspace = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cf-live-run-'));
		await fs.promises.writeFile(path.join(workspace, 'hello.txt'), 'Hello, World!\n', 'utf8');
		for (const args of [
			['init'],
			['config', 'user.email', 'harness@example.test'],
			['config', 'user.name', 'Harness Test'],
			['add', '.'],
			['commit', '-m', 'init'],
		]) {
			const git = spawnSync('git', args, { cwd: workspace, encoding: 'utf8' });
			if (git.status !== 0) throw new Error(git.stderr || git.stdout);
		}
		const key = await liveKey();
		const result = await runAgent({
			workspace,
			task: 'Change hello.txt so it says Hello, CodeForge!',
			llm: { baseUrl: BASE, model: MODEL, apiKey: key, provider: 'openai' },
			limits: { maxSteps: 12, hardCap: 24, timeoutMs: 180_000 },
			connectMcp: false,
			weakProfile: true,
		});
		expect(fs.readFileSync(path.join(workspace, 'hello.txt'), 'utf8')).toMatch(/CodeForge/);
		expect(result.patch.trim().length).toBeGreaterThan(0);
		expect(result.patch).toContain('hello.txt');
	}, 180_000);
});
