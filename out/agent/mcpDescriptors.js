"use strict";
/**
 * MCP tool descriptors on disk so the model can read a schema before mcp_call.
 * Server env, headers and args are never written.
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
exports.publishMcpDescriptors = publishMcpDescriptors;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const environmentContext_1 = require("./environmentContext");
function slug(name) {
    const clean = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_').slice(0, 80);
    return clean || 'server';
}
async function publishMcpDescriptors(tools) {
    const root = (0, environmentContext_1.mcpDescriptorsDir)();
    await fs.promises.mkdir(root, { recursive: true });
    const live = new Set();
    const byServer = new Map();
    for (const tool of tools) {
        const server = slug(tool.server);
        live.add(server);
        const list = byServer.get(server) ?? [];
        list.push(tool);
        byServer.set(server, list);
    }
    for (const [server, list] of byServer) {
        const dir = path.join(root, server);
        await fs.promises.mkdir(dir, { recursive: true });
        const names = new Set();
        for (const tool of list) {
            const file = slug(tool.name);
            names.add(`${file}.json`);
            const body = {
                name: tool.name,
                description: tool.description ?? '',
                inputSchema: tool.inputSchema ?? { type: 'object', properties: {} },
            };
            await fs.promises.writeFile(path.join(dir, `${file}.json`), JSON.stringify(body, null, 2), 'utf8');
        }
        const status = [
            `# ${list[0]?.server || server}`,
            '',
            `Tools: ${list.length}`,
            '',
            ...list.map(tool => `- ${tool.name}`),
            '',
        ].join('\n');
        await fs.promises.writeFile(path.join(dir, 'SERVER.md'), status, 'utf8');
        for (const existing of await fs.promises.readdir(dir)) {
            if (!existing.endsWith('.json'))
                continue;
            if (!names.has(existing))
                await fs.promises.unlink(path.join(dir, existing)).catch(() => undefined);
        }
    }
    for (const existing of await fs.promises.readdir(root)) {
        if (existing.startsWith('.'))
            continue;
        if (live.has(existing))
            continue;
        await fs.promises.rm(path.join(root, existing), { recursive: true, force: true });
    }
}
//# sourceMappingURL=mcpDescriptors.js.map