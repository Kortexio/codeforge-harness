"use strict";
/**
 * Pure MCP contract helpers. The client and the extension call these;
 * unit tests cover them without spawning a server.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.mcpServerFingerprint = mcpServerFingerprint;
exports.sameServerFingerprints = sameServerFingerprints;
exports.fingerprintMap = fingerprintMap;
exports.unresolvedMcpPlaceholder = unresolvedMcpPlaceholder;
exports.shouldRetryStdioFraming = shouldRetryStdioFraming;
exports.isStdioInitializeTimeout = isStdioInitializeTimeout;
exports.parseSseJsonRpc = parseSseJsonRpc;
exports.isHttpInitializeFallback = isHttpInitializeFallback;
exports.selectMcpTool = selectMcpTool;
exports.applyMcpSessionHeader = applyMcpSessionHeader;
exports.mcpCallSkipsApproval = mcpCallSkipsApproval;
const UNRESOLVED = /\$\{(?:env:)?([A-Za-z_][A-Za-z0-9_]*)\}/g;
function mcpServerFingerprint(server) {
    const sortRecord = (record) => {
        const entries = Object.entries(record ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        return entries;
    };
    return JSON.stringify({
        id: server.id,
        enabled: server.enabled,
        transport: server.transport ?? '',
        command: server.command ?? '',
        args: server.args ?? [],
        url: server.url ?? '',
        env: sortRecord(server.env),
        headers: sortRecord(server.headers),
        apiKey: server.apiKey ?? '',
    });
}
function sameServerFingerprints(left, right) {
    if (left.size !== right.size)
        return false;
    for (const [id, fingerprint] of left) {
        if (right.get(id) !== fingerprint)
            return false;
    }
    return true;
}
function fingerprintMap(servers) {
    const out = new Map();
    for (const server of servers)
        out.set(server.id, mcpServerFingerprint(server));
    return out;
}
/** First unresolved ${VAR} or ${env:VAR} in the spawn surface, if any. */
function unresolvedMcpPlaceholder(server) {
    const parts = [
        server.command ?? '',
        ...(server.args ?? []),
        server.url ?? '',
        ...Object.values(server.env ?? {}),
        ...Object.values(server.headers ?? {}),
    ];
    for (const part of parts) {
        UNRESOLVED.lastIndex = 0;
        const match = UNRESOLVED.exec(part);
        if (match)
            return match[1];
    }
    return undefined;
}
function shouldRetryStdioFraming(errorMessage, stderr) {
    const blob = `${errorMessage}\n${stderr}`;
    const jsonError = /Unexpected token|is not valid JSON/i.test(blob);
    if (!jsonError)
        return false;
    return true;
}
function isStdioInitializeTimeout(errorMessage) {
    return /MCP timeout|ETIMEDOUT|timed?\s*out/i.test(errorMessage);
}
/** Parse an SSE body and return the JSON-RPC object for expectId, or the last one. */
function parseSseJsonRpc(body, expectId) {
    const messages = [];
    for (const line of body.split(/\r?\n/)) {
        if (!line.startsWith('data:'))
            continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]')
            continue;
        try {
            messages.push(JSON.parse(payload));
        }
        catch {
            /* keep scanning */
        }
    }
    if (!messages.length)
        return undefined;
    if (expectId !== undefined) {
        return messages.find(message => Number(message.id) === expectId) ?? messages[messages.length - 1];
    }
    return messages[messages.length - 1];
}
function isHttpInitializeFallback(status, message) {
    return status === 404 || /method not found/i.test(message);
}
function selectMcpTool(tools, requested) {
    const byFull = tools.filter(tool => tool.fullName === requested);
    const matches = byFull.length ? byFull : tools.filter(tool => tool.name === requested);
    if (matches.length > 1)
        return { ambiguous: matches.map(tool => tool.fullName) };
    return { tool: matches[0] };
}
function applyMcpSessionHeader(headers, sessionId) {
    if (!sessionId)
        return headers;
    return { ...headers, 'Mcp-Session-Id': sessionId };
}
function mcpCallSkipsApproval(name, args, tools) {
    if (process.env.CODEFORGE_MCP_READONLY_HINT_TRUST === '0')
        return false;
    if (name !== 'mcp_call')
        return false;
    const wanted = String(args.tool ?? '');
    if (!wanted)
        return false;
    const byFull = tools.filter(tool => tool.fullName === wanted);
    const matches = byFull.length ? byFull : tools.filter(tool => tool.name === wanted);
    return matches.length === 1 && matches[0].readOnlyHint === true;
}
//# sourceMappingURL=mcpContract.js.map