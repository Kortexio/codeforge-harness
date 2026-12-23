import * as http from 'http';
import { randomUUID } from 'crypto';
import { runAgent, type RunAgentOptions, type RunAgentResult } from './runAgent';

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

export function createHarnessServer(opts: HarnessServerOptions = {}): http.Server {
	const jobs = new Map<string, Job>();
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
		const match = /^\/v1\/runs\/([^/]+)$/.exec(url.pathname);
		if (req.method === 'GET' && match) {
			const job = jobs.get(match[1]);
			if (!job) {
				send(res, 404, { error: 'run not found' });
				return;
			}
			send(res, 200, job);
			return;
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
