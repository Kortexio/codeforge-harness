"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.kindLine = kindLine;
exports.appendKindLine = appendKindLine;
exports.parseKindLine = parseKindLine;
const KIND_RE = /^kind:\s*([a-z_]+)\s*$/im;
function kindLine(kind) {
    return `kind: ${kind}`;
}
/** Append `kind: …` once if missing. */
function appendKindLine(output, kind) {
    const body = String(output ?? '');
    if (KIND_RE.test(body))
        return body;
    const trimmed = body.replace(/\s+$/, '');
    return trimmed ? `${trimmed}\n${kindLine(kind)}` : kindLine(kind);
}
function parseKindLine(output) {
    const m = KIND_RE.exec(String(output ?? ''));
    if (!m)
        return undefined;
    const k = m[1];
    switch (k) {
        case 'command_not_found':
        case 'edit_not_found':
        case 'already_applied':
        case 'timeout':
        case 'mcp_failed':
            return k;
        default:
            return undefined;
    }
}
//# sourceMappingURL=toolFailureKind.js.map