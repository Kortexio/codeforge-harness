"use strict";
/**
 * Evidence before the first reply: repository hits, or a web search of the task
 * when the repo does not cover it. The query is the task text (no intent classifier).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.USEFUL_RETRIEVE_SCORE = exports.retrieveQueryForTask = void 0;
exports.selectUsefulHits = selectUsefulHits;
exports.knowledgePrefetchEnabled = knowledgePrefetchEnabled;
exports.formatRepoHits = formatRepoHits;
exports.attachEvidenceToLastToolResult = attachEvidenceToLastToolResult;
exports.buildKnowledgeMarkdown = buildKnowledgeMarkdown;
const agentPrefs_1 = require("../settings/agentPrefs");
const workspaceIndex_1 = require("../intelligence/workspaceIndex");
const clip_1 = require("./clip");
const retrieveQuery_1 = require("./retrieveQuery");
const webTools_1 = require("./webTools");
var retrieveQuery_2 = require("./retrieveQuery");
Object.defineProperty(exports, "retrieveQueryForTask", { enumerable: true, get: function () { return retrieveQuery_2.retrieveQueryForTask; } });
exports.USEFUL_RETRIEVE_SCORE = 0.05;
const RETRIEVE_CHARS = 3500;
const WEB_CHARS = 2500;
function selectUsefulHits(hits) {
    return hits.filter(h => (h.score ?? 1) > exports.USEFUL_RETRIEVE_SCORE && h.text.trim().length > 0);
}
function knowledgePrefetchEnabled() {
    try {
        return (0, agentPrefs_1.readAiPref)('knowledgePrefetch', true) !== false;
    }
    catch {
        return true;
    }
}
function formatRepoHits(hits) {
    const lines = ['### REPO EVIDENCE'];
    let used = lines[0].length;
    for (const h of hits) {
        const end = h.endLine ?? h.startLine;
        const block = `#### ${h.path}:${h.startLine}-${end} score=${(h.score ?? 0).toFixed(3)}\n${h.text.slice(0, 500)}`;
        if (used + block.length > RETRIEVE_CHARS)
            break;
        lines.push(block);
        used += block.length;
    }
    return lines.join('\n');
}
/**
 * Adds evidence to the end of the last tool result, after its clip. No new user turn: the
 * evidence sits next to the tool output it was gathered for. Returns the messages unchanged
 * when there is no tool result to attach to.
 */
function attachEvidenceToLastToolResult(messages, evidence) {
    if (!evidence.trim())
        return messages;
    for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i];
        if (m.role !== 'tool' || typeof m.content !== 'string')
            continue;
        const next = [...messages];
        next[i] = { ...m, content: `${m.content}\n\n${evidence}` };
        return next;
    }
    return messages;
}
async function buildKnowledgeMarkdown(opts) {
    const enabled = opts.enabled ?? knowledgePrefetchEnabled();
    if (!enabled)
        return { markdown: '', usedWeb: false, repoHits: 0 };
    const task = opts.task.trim();
    if (!task)
        return { markdown: '', usedWeb: false, repoHits: 0 };
    const query = (0, retrieveQuery_1.retrieveQueryForTask)(task, opts.symptom);
    const retrieve = opts.retrieve ?? ((q, k) => (0, workspaceIndex_1.retrieveSnippets)(q, k));
    let hits = [];
    try {
        hits = selectUsefulHits(await retrieve(query, 6));
    }
    catch {
        hits = [];
    }
    if (hits.length) {
        return { markdown: formatRepoHits(hits), usedWeb: false, repoHits: hits.length };
    }
    if (opts.allowWeb === false)
        return { markdown: '', usedWeb: false, repoHits: 0 };
    const search = opts.search ?? webTools_1.webSearch;
    let web = '';
    try {
        web = await search(query.slice(0, 400), 5);
    }
    catch (err) {
        web = `Error: web prefetch failed: ${err instanceof Error ? err.message : String(err)}`;
    }
    return {
        markdown: [
            '### WEB EVIDENCE',
            'No useful repository snippets for this task. Public search for the task text:',
            (0, clip_1.clipData)(web, WEB_CHARS),
            'If this does not support the fact, call web_search with a more specific query and web_fetch one result. Do not invent APIs, versions, or external behavior.',
        ].join('\n'),
        usedWeb: true,
        repoHits: 0,
    };
}
//# sourceMappingURL=knowledgePrefetch.js.map