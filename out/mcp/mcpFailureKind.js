"use strict";
/**
 * Classify MCP connect failures for lastRefreshSummary (agent-readable).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.classifyMcpFailureMessage = classifyMcpFailureMessage;
exports.formatMcpFailureEntry = formatMcpFailureEntry;
function classifyMcpFailureMessage(msg) {
    const m = String(msg || '');
    if (/\b401\b|unauthorized|authentication/i.test(m))
        return '401';
    if (/timeout|ETIMEDOUT|timed?\s*out/i.test(m))
        return 'timeout';
    if (/\bexit(?:ed|ing)?\b|\bcode\s+\d+|EPIPE|ENOENT/i.test(m))
        return 'exit';
    return 'other';
}
/** One failure line: "name: timeout — detail" (keeps kind: mcp_failed on the summary). */
function formatMcpFailureEntry(serverName, msg) {
    const cls = classifyMcpFailureMessage(msg);
    const detail = msg.trim().slice(0, 200);
    if (cls === 'other')
        return `${serverName}: ${detail}`;
    return `${serverName}: ${cls} — ${detail}`;
}
//# sourceMappingURL=mcpFailureKind.js.map