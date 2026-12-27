"use strict";
/**
 * Context engine — budget allocation, source ranking, assembly.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_BUDGET = void 0;
exports.estimateTokens = estimateTokens;
exports.charsFor = charsFor;
exports.rankSources = rankSources;
exports.assembleContext = assembleContext;
exports.factsSource = factsSource;
const stableFacts_1 = require("../agent/stableFacts");
exports.DEFAULT_BUDGET = {
    total: 32768,
    alloc: {
        system: 0.12,
        status: 0.05,
        wiki_session: 0.1,
        wiki_project: 0.1,
        facts: 0.06,
        lessons: 0.06,
        ide: 0.08,
        retrieve: 0.12,
        git: 0.05,
        mcp: 0.04,
        history: 0.22,
        extension: 0.08,
    },
};
const RANK = {
    system: 100,
    status: 96,
    wiki_session: 90,
    facts: 88,
    lessons: 92,
    wiki_project: 85,
    ide: 80,
    extension: 75,
    retrieve: 70,
    git: 60,
    mcp: 50,
    history: 40,
};
/** Kinds that receive leftover budget after others fit. */
const LEFTOVER_KINDS = ['retrieve', 'history'];
function estimateTokens(text) {
    return Math.ceil((text?.length ?? 0) / 4);
}
function charsFor(budget, kind) {
    const frac = budget.alloc[kind] ?? 0.05;
    return Math.max(500, Math.floor(budget.total * frac * 4));
}
function rankSources(sources) {
    return [...sources].sort((a, b) => {
        const pa = a.priority || RANK[a.kind] || 0;
        const pb = b.priority || RANK[b.kind] || 0;
        if (pb !== pa)
            return pb - pa;
        return (b.content?.length || 0) - (a.content?.length || 0);
    });
}
function bodyFromSource(src, maxChars) {
    if (src.items?.length) {
        const sorted = [...src.items].sort((a, b) => b.priority - a.priority);
        const parts = [];
        let used = 0;
        for (const item of sorted) {
            const t = item.text.trim();
            if (!t)
                continue;
            if (used + t.length + 2 > maxChars && parts.length > 0)
                continue;
            if (t.length > maxChars && parts.length === 0) {
                parts.push(t.slice(0, maxChars) + `\n…[${src.kind} truncated]`);
                used = maxChars;
                break;
            }
            parts.push(t);
            used += t.length + 2;
        }
        return parts.join('\n\n');
    }
    let body = src.content.trim();
    if (src.noTruncate)
        return body;
    if (body.length > maxChars) {
        body = body.slice(0, maxChars) + `\n…[${src.kind} truncated]`;
    }
    return body;
}
function assembleContext(sources, budget = exports.DEFAULT_BUDGET) {
    const ranked = rankSources(sources.filter(s => s.content.trim() || s.items?.length));
    const parts = [];
    const included = [];
    let used = 0;
    const hardCap = Math.floor(budget.total * 0.85);
    const usedCharsByKind = new Map();
    for (const src of ranked) {
        const maxChars = charsFor(budget, src.kind);
        const body = bodyFromSource(src, maxChars);
        if (!body.trim())
            continue;
        const tok = estimateTokens(body);
        if (used + tok > hardCap && included.length > 0) {
            continue;
        }
        parts.push(body);
        included.push(src.kind);
        used += tok;
        usedCharsByKind.set(src.kind, (usedCharsByKind.get(src.kind) ?? 0) + body.length);
    }
    // Leftover budget → retrieve / history: try to expand itemized sources already included.
    const leftoverTokens = hardCap - used;
    if (leftoverTokens > 200) {
        for (const kind of LEFTOVER_KINDS) {
            const src = ranked.find(s => s.kind === kind && s.items?.length);
            if (!src || !included.includes(kind))
                continue;
            const baseMax = charsFor(budget, kind);
            const extraChars = leftoverTokens * 4;
            const expanded = bodyFromSource(src, baseMax + extraChars);
            const idx = included.indexOf(kind);
            if (idx >= 0 && expanded.length > parts[idx].length) {
                const delta = estimateTokens(expanded) - estimateTokens(parts[idx]);
                if (used + delta <= hardCap) {
                    parts[idx] = expanded;
                    used += delta;
                }
            }
        }
    }
    return {
        markdown: parts.join('\n\n'),
        usedTokens: used,
        included,
    };
}
function factsSource(facts) {
    const block = (0, stableFacts_1.formatStableFactsBlock)((0, stableFacts_1.normalizeFacts)(facts));
    if (!block)
        return null;
    return { kind: 'facts', priority: RANK.facts, content: block };
}
//# sourceMappingURL=engine.js.map