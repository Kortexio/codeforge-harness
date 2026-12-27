"use strict";
/**
 * MCP outbound — expose project wiki + retrieve to external MCP clients (HTTP loopback).
 */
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
exports.getOutboundMcpStatus = getOutboundMcpStatus;
exports.startOutboundMcp = startOutboundMcp;
exports.stopOutboundMcp = stopOutboundMcp;
const http = __importStar(require("http"));
const projectWiki_1 = require("../memory/projectWiki");
let server;
let listenPort;
function getOutboundMcpStatus() {
    return {
        running: !!server,
        port: listenPort,
        url: listenPort ? `http://127.0.0.1:${listenPort}/mcp` : undefined,
    };
}
function createOutboundHandler(fallbackPort) {
    const handle = async (req, res) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Content-Type', 'application/json');
        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }
        const url = new URL(req.url ?? '/', `http://127.0.0.1:${listenPort ?? fallbackPort}`);
        if (req.method === 'GET' && url.pathname === '/health') {
            res.writeHead(200);
            res.end(JSON.stringify({ ok: true, service: 'codeforge-mcp-outbound' }));
            return;
        }
        if (req.method === 'GET' && url.pathname === '/mcp/tools') {
            res.writeHead(200);
            res.end(JSON.stringify({
                tools: [
                    {
                        name: 'wiki_list',
                        description: 'List project wiki documents',
                    },
                    {
                        name: 'wiki_read',
                        description: 'Read a project wiki document by id',
                        inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
                    },
                    {
                        name: 'wiki_search',
                        description: 'Search project wiki',
                        inputSchema: {
                            type: 'object',
                            properties: { query: { type: 'string' } },
                            required: ['query'],
                        },
                    },
                    {
                        name: 'wiki_facts',
                        description: 'List current temporal facts',
                    },
                ],
            }));
            return;
        }
        if (req.method === 'POST' && url.pathname === '/mcp/call') {
            const body = await readBody(req);
            let parsed;
            try {
                parsed = JSON.parse(body || '{}');
            }
            catch {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'invalid JSON' }));
                return;
            }
            try {
                const result = handleTool(parsed.tool ?? '', parsed.arguments ?? {});
                res.writeHead(200);
                res.end(JSON.stringify({ ok: true, result }));
            }
            catch (err) {
                res.writeHead(500);
                res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
            }
            return;
        }
        res.writeHead(404);
        res.end(JSON.stringify({ error: 'not found' }));
    };
    return (req, res) => {
        void handle(req, res);
    };
}
async function listenOnPort(tryPort, preferredPort) {
    server = http.createServer(createOutboundHandler(preferredPort));
    await new Promise((resolve, reject) => {
        const onError = (err) => {
            server?.off('listening', onListening);
            reject(err);
        };
        const onListening = () => {
            server?.off('error', onError);
            listenPort = tryPort;
            resolve();
        };
        server.once('error', onError);
        server.listen(tryPort, '127.0.0.1', onListening);
    });
}
/** Prefer `port`, then port+1 … port+9 when EADDRINUSE (multi-instance / parallel IDEs). */
async function startOutboundMcp(port = 3847) {
    if (server)
        return getOutboundMcpStatus();
    const lastPort = port + 9;
    let lastErr;
    for (let tryPort = port; tryPort <= lastPort; tryPort++) {
        try {
            await listenOnPort(tryPort, port);
            return getOutboundMcpStatus();
        }
        catch (err) {
            lastErr = err;
            const code = err && typeof err === 'object' && 'code' in err
                ? String(err.code)
                : undefined;
            const failed = server;
            server = undefined;
            listenPort = undefined;
            if (failed) {
                try {
                    failed.close();
                }
                catch {
                    /* ignore */
                }
            }
            if (code === 'EADDRINUSE' && tryPort < lastPort) {
                continue;
            }
            throw err;
        }
    }
    throw lastErr instanceof Error ? lastErr : new Error(`No free port in ${port}-${lastPort}`);
}
async function stopOutboundMcp() {
    if (!server)
        return;
    await new Promise(resolve => server.close(() => resolve()));
    server = undefined;
    listenPort = undefined;
}
function handleTool(tool, args) {
    const wiki = (0, projectWiki_1.getProjectWikiStore)();
    switch (tool) {
        case 'wiki_list':
            return wiki.listDocuments().map(d => ({ id: d.id, title: d.title, summary: d.summary }));
        case 'wiki_read': {
            const doc = wiki.getDocument(String(args.id ?? ''));
            if (!doc)
                throw new Error('document not found');
            return doc;
        }
        case 'wiki_search':
            return wiki.search(String(args.query ?? ''), 8);
        case 'wiki_facts':
            return wiki.currentFacts();
        default:
            throw new Error(`unknown tool: ${tool}`);
    }
}
function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}
//# sourceMappingURL=outbound.js.map