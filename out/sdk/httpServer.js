"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHarnessServer = createHarnessServer;
exports.listenHarnessServer = listenHarnessServer;
const http = __importStar(require("http"));
const crypto_1 = require("crypto");
const runAgent_1 = require("./runAgent");
const chatSession_1 = require("./chatSession");
const settingsSdk_1 = require("./settingsSdk");
function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', c => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}
function send(res, status, body) {
    const json = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(json);
}
function pushEvent(live, type, payload) {
    const ev = { type, payload, ts: new Date().toISOString() };
    live.events.push(ev);
    const waiters = live.waiters.splice(0);
    for (const waiter of waiters)
        waiter(ev);
}
function createHarnessServer(opts = {}) {
    void opts;
    const jobs = new Map();
    const sessions = new Map();
    return http.createServer(async (req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        if (req.method === 'GET' && url.pathname === '/health') {
            send(res, 200, { ok: true });
            return;
        }
        if (req.method === 'POST' && url.pathname === '/v1/runs') {
            let parsed;
            try {
                parsed = JSON.parse(await readBody(req));
            }
            catch {
                send(res, 400, { error: 'invalid JSON body' });
                return;
            }
            const id = (0, crypto_1.randomUUID)();
            const job = { id, status: 'running' };
            jobs.set(id, job);
            send(res, 202, { id, status: job.status });
            void (0, runAgent_1.runAgent)(parsed)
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
                const state = await settingsSdk_1.settingsSdk.getState();
                send(res, 200, { ...state, secrets: undefined });
            }
            catch (err) {
                send(res, 500, { error: err instanceof Error ? err.message : String(err) });
            }
            return;
        }
        if (req.method === 'PUT' && url.pathname === '/v1/settings') {
            try {
                const parsed = JSON.parse(await readBody(req));
                await settingsSdk_1.settingsSdk.save(parsed);
                send(res, 200, { ok: true });
            }
            catch (err) {
                send(res, 400, { error: err instanceof Error ? err.message : String(err) });
            }
            return;
        }
        if (req.method === 'POST' && url.pathname === '/v1/sessions') {
            let parsed;
            try {
                parsed = JSON.parse(await readBody(req));
            }
            catch {
                send(res, 400, { error: 'invalid JSON body' });
                return;
            }
            if (!parsed.workspace) {
                send(res, 400, { error: 'workspace is required' });
                return;
            }
            try {
                const live = {
                    session: undefined,
                    events: [],
                    waiters: [],
                };
                const session = await (0, chatSession_1.openChatSession)({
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
            }
            catch (err) {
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
                const waiter = (ev) => {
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
                    const body = JSON.parse(await readBody(req));
                    if (!body.text?.trim()) {
                        send(res, 400, { error: 'text is required' });
                        return;
                    }
                    const result = await live.session.send(body.text, { attachments: body.attachments });
                    pushEvent(live, 'turn', result);
                    send(res, 200, result);
                }
                catch (err) {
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
                    const body = JSON.parse(await readBody(req));
                    if (!body.note?.trim()) {
                        send(res, 400, { error: 'note is required' });
                        return;
                    }
                    live.session.steer(body.note);
                    send(res, 200, { ok: true });
                }
                catch (err) {
                    send(res, 400, { error: err instanceof Error ? err.message : String(err) });
                }
                return;
            }
            if (req.method === 'POST' && action === 'continue') {
                try {
                    const result = await live.session.continueTurn();
                    pushEvent(live, 'turn', result);
                    send(res, 200, result);
                }
                catch (err) {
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
function listenHarnessServer(opts = {}) {
    const host = opts.host || '127.0.0.1';
    const port = opts.port ?? 8787;
    const server = createHarnessServer(opts);
    return new Promise((resolve, reject) => {
        server.listen(port, host, () => resolve(server));
        server.on('error', reject);
    });
}
//# sourceMappingURL=httpServer.js.map