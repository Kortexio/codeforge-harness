"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MCP_RESULT_MAX_CHARS = void 0;
exports.formatMcpResult = formatMcpResult;
const clip_1 = require("../agent/clip");
exports.MCP_RESULT_MAX_CHARS = 24_000;
function formatMcpResult(result, maxChars = exports.MCP_RESULT_MAX_CHARS) {
    if (result == null)
        return '(empty)';
    const r = result;
    let text;
    if (typeof result === 'string') {
        text = result;
    }
    else if (Array.isArray(r.content)) {
        text = r.content.map(c => c.text ?? JSON.stringify(c)).join('\n');
    }
    else {
        text = JSON.stringify(result, null, 2);
    }
    const itemError = r.isError === true || r.content?.some(c => c.isError === true || c.type === 'error');
    if (itemError && !/^error:/i.test(text.trim())) {
        text = `Error: ${text}`;
    }
    return (0, clip_1.clipData)(text, maxChars);
}
//# sourceMappingURL=mcpResultFormat.js.map