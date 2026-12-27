import * as http from 'http';
import { randomUUID } from 'crypto';
import { runAgent, type RunAgentOptions, type RunAgentResult } from './runAgent';
import { ChatSession, openChatSession, type ChatSessionOptions } from './chatSession';
import { settingsSdk } from './settingsSdk';
import type { AiSettingsState } from '../settings/aiSettingsStore';

export interface HarnessServerOptions {
	host?: string;
	port?: number;
}

interface Job {
	id: string;
	status: 'running' | 'done' | 'error';
	result?: RunAgentResult;
	error?: string;
}

interface SessionEvent {
	type: string;
	payload: unknown;
	ts: string;
}

interface LiveSession {
	session: ChatSession;
	events: SessionEvent[];
	waiters: Array<(ev: SessionEvent) => void>;
}

function readBody(req: http.IncomingMessage): Promise<string> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		req.on('data', c => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
		req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
		req.on('error', reject);
	});
}

function send(res: http.ServerResponse, status: number, body: unknown): void {
	const json = JSON.stringify(body);
	res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
	res.end(json);
}

function pushEvent(live: LiveSession, type: string, payload: unknown): void {
	const ev: SessionEvent = { type, payload, ts: new Date().toISOString() };
	live.events.push(ev);
	const waiters = live.waiters.splice(0);
	for (const waiter of waiters) waiter(ev);
}

export function createHarnessServer(opts: HarnessServerOptions = {}): http.Server {
	void opts;
	const jobs = new Map<string, Job>();
	const sessions = new Map<string, LiveSession>();
	return http.createServer(async (req, res) => {
		const url = new URL(req.url || '/', 'http://127.0.0.1');
		if (req.method === 'GET' && url.pathname === '/health') {
			send(res, 200, { ok: true });
			return;
		}
		if (req.method === 'POST' && url.pathname === '/v1/runs') {
			let parsed: RunAgentOptions;
			try {
				parsed = JSON.parse(await readBody(req)) as RunAgentOptions;
			} catch {
				send(res, 400, { error: 'invalid JSON body' });
				return;
			}
			const id = randomUUID();
			const job: Job = { id, status: 'running' };
			jobs.set(id, job);
			send(res, 202, { id, status: job.status });
			void runAgent(parsed)
				.then(result => {
					job.status = 'done';
					job.result = result;
				})
				.catch(err => {
					job.status = 'error';
					job.error = err instanceof Error ? err.message : String(err);
				});
			return;
		}
		const runMatch = /^\/v1\/runs\/([^/]+)$/.exec(url.pathname);
		if (req.method === 'GET' && runMatch) {
			const job = jobs.get(runMatch[1]);
			if (!job) {
				send(res, 404, { error: 'run not found' });
				return;
			}
			send(res, 200, job);
			return;
		}
		if (req.method === 'GET' && url.pathname === '/v1/settings') {
			try {
				const state = await settingsSdk.getState();
				send(res, 200, { ...state, secrets: undefined });
			} catch (err) {
				send(res, 500, { error: err instanceof Error ? err.message : String(err) });
			}
			return;
		}
		if (req.method === 'PUT' && url.pathname === '/v1/settings') {
			try {
				const parsed = JSON.parse(await readBody(req)) as AiSettingsState;
				await settingsSdk.save(parsed);
				send(res, 200, { ok: true });
			} catch (err) {
				send(res, 400, { error: err instanceof Error ? err.message : String(err) });
			}
			return;
		}
		if (req.method === 'POST' && url.pathname === '/v1/sessions') {
			let parsed: ChatSessionOptions;
			try {
				parsed = JSON.parse(await readBody(req)) as ChatSessionOptions;
			} catch {
				send(res, 400, { error: 'invalid JSON body' });
				return;
			}
			if (!parsed.workspace) {
				send(res, 400, { error: 'workspace is required' });
				return;
			}
			try {
				const live: LiveSession = {
					session: undefined as unknown as ChatSession,
					events: [],
					waiters: [],
				};
				const session = await openChatSession({
					...parsed,
					connectMcp: parsed.connectMcp ?? false,
					onStreamingText: text => pushEvent(live, 'streaming', { text }),
					onActivity: ev => pushEvent(live, 'activity', ev),
					onStatus: text => pushEvent(live, 'status', { text }),
					onLoopExit: exit => pushEvent(live, 'loopExit', { exit }),
				});
				live.session = session;
				sessions.set(session.id, live);
				send(res, 201, { id: session.id, mode: session.currentMode });
			} catch (err) {
				send(res, 400, { error: err instanceof Error ? err.message : String(err) });
			}
			return;
		}
		const sessionMatch = /^\/v1\/sessions\/([^/]+)(?:\/(send|cancel|steer|continue|events))?$/.exec(url.pathname);
		if (sessionMatch) {
			const live = sessions.get(sessionMatch[1]);
			if (!live) {
				send(res, 404, { error: 'session not found' });
				return;
			}
			const action = sessionMatch[2];
			if (req.method === 'GET' && action === 'events') {
				res.writeHead(200, {
					'Content-Type': 'text/event-stream; charset=utf-8',
					'Cache-Control': 'no-cache',
					Connection: 'keep-alive',
				});
				for (const ev of live.events) {
					res.write(`data: ${JSON.stringify(ev)}\n\n`);
				}
				const waiter = (ev: SessionEvent) => {
					res.write(`data: ${JSON.stringify(ev)}\n\n`);
				};
				live.waiters.push(waiter);
				req.on('close', () => {
					live.waiters = live.waiters.filter(w => w !== waiter);
				});
				return;
			}
			if (req.method === 'POST' && action === 'send') {
				try {
					const body = JSON.parse(await readBody(req)) as { text?: string; attachments?: string[] };
					if (!body.text?.trim()) {
						send(res, 400, { error: 'text is required' });
						return;
					}
					const result = await live.session.send(body.text, { attachments: body.attachments });
					pushEvent(live, 'turn', result);
					send(res, 200, result);
				} catch (err) {
					send(res, 400, { error: err instanceof Error ? err.message : String(err) });
				}
				return;
			}
			if (req.method === 'POST' && action === 'cancel') {
				live.session.cancel();
				send(res, 200, { ok: true });
				return;
			}
			if (req.method === 'POST' && action === 'steer') {
				try {
					const body = JSON.parse(await readBody(req)) as { note?: string };
					if (!body.note?.trim()) {
						send(res, 400, { error: 'note is required' });
						return;
					}
					live.session.steer(body.note);
					send(res, 200, { ok: true });
				} catch (err) {
					send(res, 400, { error: err instanceof Error ? err.message : String(err) });
				}
				return;
			}
			if (req.method === 'POST' && action === 'continue') {
				try {
					const result = await live.session.continueTurn();
					pushEvent(live, 'turn', result);
					send(res, 200, result);
				} catch (err) {
					send(res, 400, { error: err instanceof Error ? err.message : String(err) });
				}
				return;
			}
			if (req.method === 'GET' && !action) {
				send(res, 200, {
					id: live.session.id,
					mode: live.session.currentMode,
					continueAvailable: live.session.continueAvailable,
				});
				return;
			}
		}
		send(res, 404, { error: 'not found' });
	});
}

export function listenHarnessServer(opts: HarnessServerOptions = {}): Promise<http.Server> {
	const host = opts.host || '127.0.0.1';
	const port = opts.port ?? 8787;
	const server = createHarnessServer(opts);
	return new Promise((resolve, reject) => {
		server.listen(port, host, () => resolve(server));
		server.on('error', reject);
	});
}
