"use strict";
/**
 * Load MCP servers from Cursor-compatible mcp.json files.
 *
 * CodeForge connects only to the servers saved in Settings. These readers exist
 * so Import can copy ~/.CodeForge/mcp.json into that list. Startup does not
 * connect from a mcp.json file. Another app's ~/.cursor/mcp.json is never read.
 *
 * Schema fields: type, command, args, env, envFile, url, headers, auth, disabled/enabled
 * Interpolation: ${env:NAME}, ${userHome}, ${workspaceFolder}, ${workspaceFolderBasename},
 * ${pathSeparator}, ${/}, plus legacy ${NAME} for env keys.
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
exports.codeforgeMcpJsonFile = codeforgeMcpJsonFile;
exports.includeUserCatalog = includeUserCatalog;
exports.mcpServersMissingFromList = mcpServersMissingFromList;
exports.resolveMcpJsonPaths = resolveMcpJsonPaths;
exports.parseEnvFile = parseEnvFile;
exports.loadMcpServersFromJsonFiles = loadMcpServersFromJsonFiles;
exports.mergeMcpServerLists = mergeMcpServerLists;
exports.ensureCodeforgeMcpJson = ensureCodeforgeMcpJson;
exports.parseCursorMcpSnippet = parseCursorMcpSnippet;
exports.loadCursorMcpJsonFile = loadCursorMcpJsonFile;
exports.writeCursorMcpJsonFile = writeCursorMcpJsonFile;
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
/** Canonical CodeForge user MCP file (Cursor schema). */
function codeforgeMcpJsonFile() {
    return path.join((0, paths_1.homeRoot)(), 'mcp.json');
}
/**
 * True unless the caller stored an explicit false.
 * `resolveMcpJsonPaths` stays workspace-only when the option is omitted.
 * The extension does not use this to connect; Import copies the user file into Settings.
 */
function includeUserCatalog(value) {
    return value !== false;
}
/** Servers from a mcp.json file whose id is not already in the settings list. */
function mcpServersMissingFromList(existing, incoming) {
    const ids = new Set(existing.map(server => server.id));
    return incoming.filter(server => !ids.has(server.id));
}
/**
 * Project files first. The user catalog is appended only when opted in, so a
 * later project entry still wins on the same server id.
 */
function resolveMcpJsonPaths(workspaceFolder, options) {
    const paths = [];
    if (options?.includeUser) {
        paths.push(codeforgeMcpJsonFile());
    }
    if (workspaceFolder) {
        paths.push(path.join(workspaceFolder, '.cursor', 'mcp.json'), path.join(workspaceFolder, '.CodeForge', 'mcp.json'));
    }
    return paths;
}
/** Parse KEY=VALUE lines from a .env file (stdio envFile, Cursor-compatible). */
function parseEnvFile(filePath) {
    const out = {};
    if (!fs.existsSync(filePath))
        return out;
    const text = fs.readFileSync(filePath, 'utf8');
    for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#'))
            continue;
        const eq = trimmed.indexOf('=');
        if (eq <= 0)
            continue;
        const key = trimmed.slice(0, eq).trim();
        let val = trimmed.slice(eq + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) ||
            (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        out[key] = val;
    }
    return out;
}
function interpolate(value, ctx, envBag) {
    let out = value;
    out = out.replace(/\$\{env:([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name) => {
        if (Object.prototype.hasOwnProperty.call(envBag, name) && envBag[name] != null) {
            return String(envBag[name]);
        }
        return process.env[name] ?? `\${env:${name}}`;
    });
    out = out.replace(/\$\{userHome\}/g, os.homedir());
    const ws = ctx.workspaceFolder ?? '';
    out = out.replace(/\$\{workspaceFolder\}/g, ws);
    out = out.replace(/\$\{workspaceFolderBasename\}/g, ws ? path.basename(ws) : '');
    out = out.replace(/\$\{pathSeparator\}/g, path.sep);
    out = out.replace(/\$\{\/\}/g, path.sep);
    // Legacy Cursor/community: ${NAME} without env: prefix
    out = out.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name) => {
        if (name === 'userHome' || name === 'workspaceFolder' || name === 'workspaceFolderBasename') {
            return _;
        }
        if (Object.prototype.hasOwnProperty.call(envBag, name) && envBag[name] != null) {
            return String(envBag[name]);
        }
        return process.env[name] ?? `\${${name}}`;
    });
    return out;
}
function resolveTransport(entry, hasUrl, hasCommand) {
    const t = (entry.type ?? entry.transport ?? '').toLowerCase();
    if (t === 'http' || t === 'sse' || t === 'streamable-http' || t === 'streamable_http') {
        return 'http';
    }
    if (t === 'stdio' || t === 'local') {
        return 'stdio';
    }
    if (hasUrl && !hasCommand)
        return 'http';
    if (hasCommand)
        return 'stdio';
    return undefined;
}
function entryToConfig(id, entry, ctx) {
    const envRaw = { ...(entry.env ?? {}) };
    // envFile first (Cursor: only for STDIO); values can still be interpolated below
    let envFilePath = entry.envFile?.trim();
    if (envFilePath) {
        envFilePath = interpolate(envFilePath, ctx, envRaw);
        if (!path.isAbsolute(envFilePath) && ctx.workspaceFolder) {
            envFilePath = path.resolve(ctx.workspaceFolder, envFilePath);
        }
        Object.assign(envRaw, parseEnvFile(envFilePath));
    }
    if (entry.auth?.CLIENT_ID && envRaw.CLIENT_ID == null) {
        envRaw.CLIENT_ID = entry.auth.CLIENT_ID;
    }
    if (entry.auth?.CLIENT_SECRET && envRaw.CLIENT_SECRET == null) {
        envRaw.CLIENT_SECRET = entry.auth.CLIENT_SECRET;
    }
    const env = {};
    for (const [k, v] of Object.entries(envRaw)) {
        env[k] = interpolate(String(v), ctx, envRaw);
    }
    const url = entry.url?.trim() ? interpolate(entry.url.trim(), ctx, env) : undefined;
    const command = entry.command?.trim()
        ? interpolate(entry.command.trim(), ctx, env)
        : undefined;
    const args = (entry.args ?? []).map(a => interpolate(String(a), ctx, env));
    const headersRaw = entry.headers ?? {};
    const headers = {};
    for (const [k, v] of Object.entries(headersRaw)) {
        headers[k] = interpolate(String(v), ctx, env);
    }
    const transport = resolveTransport(entry, !!url, !!command);
    if (!transport)
        return undefined;
    if (transport === 'http' && !url)
        return undefined;
    if (transport === 'stdio' && !command)
        return undefined;
    const enabled = entry.disabled === true ? false : entry.enabled === false ? false : true;
    // Convenience: Authorization Bearer from auth is not Cursor's model (OAuth is interactive),
    // but if headers already set Authorization we keep it; apiKey remains UI fallback.
    const apiKeyFromHeader = headers.Authorization?.replace(/^Bearer\s+/i, '').trim();
    return {
        id,
        name: id,
        transport,
        command: command || undefined,
        args: args.length ? args : undefined,
        url: url || undefined,
        headers: Object.keys(headers).length ? headers : undefined,
        env: Object.keys(env).length ? env : undefined,
        envFile: envFilePath || undefined,
        apiKey: apiKeyFromHeader || undefined,
        enabled,
    };
}
function readOneFile(filePath, ctx, log) {
    if (!fs.existsSync(filePath)) {
        return [];
    }
    try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        const map = parsed?.mcpServers;
        if (!map || typeof map !== 'object' || Array.isArray(map)) {
            log?.(`[mcp.json] ${filePath}: missing mcpServers object`);
            return [];
        }
        const out = [];
        for (const [id, entry] of Object.entries(map)) {
            if (!id?.trim() || !entry || typeof entry !== 'object')
                continue;
            const cfg = entryToConfig(id.trim(), entry, ctx);
            if (cfg)
                out.push(cfg);
        }
        log?.(`[mcp.json] ${filePath}: ${out.length} server(s)`);
        return out;
    }
    catch (err) {
        log?.(`[mcp.json] failed to read ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
        return [];
    }
}
/** Load Cursor-format mcp.json from standard locations (later path wins on same id). */
function loadMcpServersFromJsonFiles(workspaceFolder, log, options) {
    const ctx = { workspaceFolder };
    const byId = new Map();
    for (const file of resolveMcpJsonPaths(workspaceFolder, options)) {
        for (const s of readOneFile(file, ctx, log)) {
            byId.set(s.id, s);
        }
    }
    return [...byId.values()];
}
/**
 * Merge settings UI MCP with file-based MCP.
 * File entries win on the same id (mcp.json is the Cursor-compatible source of truth).
 */
function mergeMcpServerLists(fileServers, settingsServers, log) {
    const byId = new Map();
    for (const s of settingsServers) {
        byId.set(s.id, s);
    }
    for (const s of fileServers) {
        if (byId.has(s.id))
            log?.(`[mcp] ${s.id}: file wins`);
        byId.set(s.id, s);
    }
    return [...byId.values()];
}
/** Ensure ~/.CodeForge/mcp.json exists with empty Cursor schema (idempotent). */
async function ensureCodeforgeMcpJson() {
    const file = codeforgeMcpJsonFile();
    try {
        await fs.promises.mkdir(path.dirname(file), { recursive: true });
        if (!fs.existsSync(file)) {
            await fs.promises.writeFile(file, `${JSON.stringify({ mcpServers: {} }, null, 2)}\n`, 'utf8');
        }
    }
    catch {
        /* ignore */
    }
}
/**
 * Parse a Cursor-compatible mcp.json snippet:
 * - full file `{ "mcpServers": { "id": { ... } } }`
 * - map `{ "id": { ... } }`
 * - single entry `"id": { ... }` (wrapped automatically)
 */
function parseCursorMcpSnippet(text, ctx = {}) {
    let raw = text.trim().replace(/,\s*$/, '');
    if (!raw)
        throw new Error('Paste is empty');
    // Allow a bare `"name": { ... }` entry (Cursor mcpServers value shape).
    if (raw.startsWith('"') && !raw.startsWith('{')) {
        raw = `{${raw}}`;
    }
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch (err) {
        throw new Error(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Expected a JSON object');
    }
    const obj = parsed;
    let map;
    if (obj.mcpServers && typeof obj.mcpServers === 'object' && !Array.isArray(obj.mcpServers)) {
        map = obj.mcpServers;
    }
    else if (typeof obj.command === 'string' ||
        typeof obj.url === 'string' ||
        Array.isArray(obj.args)) {
        throw new Error('Include a server name key, e.g. "my-server": { "command": "npx", ... }');
    }
    else {
        map = obj;
    }
    const out = [];
    for (const [id, entry] of Object.entries(map)) {
        if (!id?.trim() || !entry || typeof entry !== 'object')
            continue;
        const cfg = entryToConfig(id.trim(), entry, ctx);
        if (cfg)
            out.push(cfg);
    }
    if (!out.length) {
        throw new Error('No valid MCP servers found (need command or url)');
    }
    return out;
}
/** Load one Cursor-format mcp.json file (tenant or project). */
function loadCursorMcpJsonFile(filePath, ctx = {}, log) {
    return readOneFile(filePath, ctx, log);
}
/** Write servers as Cursor-compatible `{ mcpServers: { ... } }`. */
function writeCursorMcpJsonFile(filePath, servers, opts) {
    const mcpServers = {};
    for (const s of servers) {
        const entry = {};
        const isHttp = s.transport === 'http' || (!!s.url && !s.command);
        if (isHttp) {
            if (s.url)
                entry.url = s.url;
            if (s.headers && Object.keys(s.headers).length)
                entry.headers = s.headers;
        }
        else {
            if (s.command)
                entry.command = s.command;
            if (s.args?.length)
                entry.args = s.args;
        }
        if (s.env && Object.keys(s.env).length) {
            if (opts?.redactEnvValues) {
                const placeholders = {};
                for (const k of Object.keys(s.env)) {
                    placeholders[k] = `\${env:${k}}`;
                }
                entry.env = placeholders;
            }
            else {
                entry.env = s.env;
            }
        }
        if (s.enabled === false)
            entry.disabled = true;
        mcpServers[s.id] = entry;
    }
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, `${JSON.stringify({ mcpServers }, null, 2)}\n`, 'utf8');
}
//# sourceMappingURL=mcpJsonFile.js.map