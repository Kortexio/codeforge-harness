"use strict";
/**
 * Pure rerank helpers for retrieve (no vscode / no network).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildRerankPrompt = buildRerankPrompt;
exports.parseKeepIndices = parseKeepIndices;
function buildRerankPrompt(query, candidates, keep) {
    const lines = candidates.map((c, i) => {
        const end = c.endLine ?? c.startLine;
        const sym = c.symbol ? ` ${c.symbol}` : '';
        const preview = c.text.replace(/\s+/g, ' ').slice(0, 180);
        return `[${i}] ${c.path}:${c.startLine}-${end}${sym}\n${preview}`;
    });
    return [
        'Select the most relevant code snippets for the query.',
        `Query: ${query}`,
        `Return ONLY JSON: {"keep":[<up to ${keep} indices>]}`,
        'Candidates:',
        ...lines,
    ].join('\n');
}
/**
 * Parse {"keep":[...]} from model output. Falls back to [] on invalid input.
 */
function parseKeepIndices(raw, candidateCount) {
    if (!raw?.trim() || candidateCount <= 0)
        return [];
    const text = raw.trim();
    let jsonStr = text;
    const fence = text.match(/\{[\s\S]*\}/);
    if (fence)
        jsonStr = fence[0];
    try {
        const parsed = JSON.parse(jsonStr);
        if (!Array.isArray(parsed.keep))
            return [];
        const seen = new Set();
        const out = [];
        for (const v of parsed.keep) {
            const n = typeof v === 'number' ? v : Number(v);
            if (!Number.isInteger(n) || n < 0 || n >= candidateCount || seen.has(n))
                continue;
            seen.add(n);
            out.push(n);
        }
        return out;
    }
    catch {
        return [];
    }
}
//# sourceMappingURL=rerank.js.map