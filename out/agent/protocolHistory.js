"use strict";
/**
 * Cross-turn tool protocol: assemble, normalize, and fit to the prompt budget.
 * Pure — no vscode.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.protocolTurns = protocolTurns;
exports.protocolThroughTurns = protocolThroughTurns;
exports.assembleProtocolHistory = assembleProtocolHistory;
exports.textHistoryForCompaction = textHistoryForCompaction;
exports.estimateHistoryTokens = estimateHistoryTokens;
exports.lastCompletedTurnStart = lastCompletedTurnStart;
exports.fitHistoryToPromptBudget = fitHistoryToPromptBudget;
exports.tracesForPriorContext = tracesForPriorContext;
const clip_1 = require("./clip");
const toolHistory_1 = require("./toolHistory");
const IMAGE_TOKEN_ESTIMATE = 1024;
function protocolTurns(entries) {
    const turns = new Set();
    for (const entry of entries ?? []) {
        if (Number.isFinite(entry.turn))
            turns.add(entry.turn);
    }
    return turns;
}
function protocolThroughTurns(entries, userTurnsKept) {
    return (entries ?? []).filter(entry => entry.turn < userTurnsKept);
}
function protocolMessage(entry) {
    if (entry.role === 'tool') {
        return {
            role: 'tool',
            content: entry.content,
            tool_call_id: entry.toolCallId,
            name: entry.name,
        };
    }
    const message = {
        role: 'assistant',
        content: entry.content,
    };
    if (entry.toolCalls?.length)
        message.tool_calls = entry.toolCalls;
    return message;
}
/**
 * Interleave stored tool protocol after each user request and before that turn's final reply.
 * Visible history is the chat text. Protocol rows are the tool calls of the same turn index.
 */
function assembleProtocolHistory(visible, protocol) {
    const byTurn = new Map();
    for (const entry of protocol ?? []) {
        const list = byTurn.get(entry.turn) ?? [];
        list.push(entry);
        byTurn.set(entry.turn, list);
    }
    const out = [];
    let turn = -1;
    for (const message of visible) {
        if (message.role === 'user') {
            turn += 1;
            out.push({ role: 'user', content: message.content });
            for (const entry of byTurn.get(turn) ?? [])
                out.push(protocolMessage(entry));
            continue;
        }
        out.push({ role: 'assistant', content: message.content });
    }
    (0, toolHistory_1.normalizeToolProtocolHistory)(out);
    return out;
}
/** Text the compaction prompt may see. Tool rows and tool-call assistants stay out. */
function textHistoryForCompaction(history) {
    const out = [];
    for (const message of history) {
        if (message.role !== 'user' && message.role !== 'assistant')
            continue;
        if (message.role === 'assistant' && message.tool_calls?.length)
            continue;
        const content = typeof message.content === 'string' ? message.content : '';
        out.push({ role: message.role, content });
    }
    return out;
}
function estimateHistoryTokens(messages, toolSchemaChars = 0) {
    let chars = toolSchemaChars;
    let images = 0;
    for (const message of messages) {
        if (Array.isArray(message.content)) {
            for (const part of message.content) {
                if (part.type === 'image_url')
                    images += 1;
                else
                    chars += part.text?.length ?? 0;
            }
            chars += JSON.stringify({ ...message, content: undefined }).length;
        }
        else {
            chars += JSON.stringify(message).length;
        }
    }
    return Math.ceil(chars / 4) + images * IMAGE_TOKEN_ESTIMATE;
}
function plain(content) {
    if (typeof content === 'string')
        return content;
    if (Array.isArray(content))
        return content.map(part => part.text ?? '').join('');
    return '';
}
/** Index of the last completed user turn. The final message is the current user request. */
function lastCompletedTurnStart(messages) {
    let lastUser = -1;
    let previousUser = -1;
    for (let i = 0; i < messages.length; i++) {
        if (messages[i].role !== 'user')
            continue;
        previousUser = lastUser;
        lastUser = i;
    }
    return previousUser;
}
function toolCountFrom(messages, from) {
    let count = 0;
    for (let i = Math.max(0, from); i < messages.length; i++) {
        if (messages[i].role === 'tool')
            count += 1;
    }
    return count;
}
function shrinkTools(messages, from, to, maxChars) {
    return messages.map((message, index) => {
        if (index < from || index >= to || message.role !== 'tool')
            return message;
        const text = plain(message.content);
        if (text.length <= maxChars)
            return message;
        return {
            ...message,
            content: (0, clip_1.clipToolOutput)(message.name || '', text, maxChars),
        };
    });
}
function digestOlder(messages, keepFrom) {
    return messages
        .slice(messages[0]?.role === 'system' ? 1 : 0, keepFrom)
        .map(message => {
        const text = plain(message.content);
        if (message.role === 'tool') {
            return `tool:${message.name || '?'}: ${(0, clip_1.clipToolOutput)(message.name || '', text, 240)}`;
        }
        if (message.role === 'assistant' && message.tool_calls?.length) {
            return `assistant tools: ${message.tool_calls.map(call => call.function.name).join(', ')}`;
        }
        return `${message.role}: ${(0, clip_1.clipData)(text, 400)}`;
    })
        .join('\n');
}
function compactBefore(messages, keepFrom) {
    if (keepFrom <= 1)
        return messages;
    const system = messages[0]?.role === 'system' ? messages[0] : { role: 'system', content: '' };
    const head = messages.slice(messages[0]?.role === 'system' ? 1 : 0, keepFrom);
    const tail = messages.slice(keepFrom);
    if (head.length < 2 || tail[0]?.role !== 'user')
        return messages;
    const digest = digestOlder(messages, keepFrom);
    const next = [
        system,
        {
            role: 'user',
            content: `Summary of older turns (tool results abbreviated):\n${(0, clip_1.clipData)(digest, 6000)}`,
        },
        ...tail,
    ];
    (0, toolHistory_1.normalizeToolProtocolHistory)(next);
    return next;
}
/**
 * Fit an assembled request to the prompt budget.
 * Recorded tool text stays while the request fits. Older results shrink first.
 * The last completed turn stays unless that turn alone does not fit.
 */
function fitHistoryToPromptBudget(messages, opts) {
    const schema = opts.toolSchemaChars ?? 0;
    const over = (rows) => estimateHistoryTokens(rows, schema) > opts.promptBudget;
    let next = messages.map(message => ({ ...message }));
    if (!over(next))
        return { messages: next };
    const lastStart = lastCompletedTurnStart(next);
    const keepRecent = lastStart > 0 ? toolCountFrom(next, lastStart) : 0;
    let cap = Math.max(400, Math.floor(opts.toolCap * 0.55));
    while (over(next) && cap >= 400) {
        const before = next;
        next = (0, toolHistory_1.softCompactToolResults)(next, cap, keepRecent);
        const unchanged = next.every((message, index) => plain(message.content) === plain(before[index]?.content));
        cap = Math.floor(cap * 0.7);
        if (unchanged && cap < 400)
            break;
    }
    if (over(next) && lastStart > 0) {
        const system = next[0]?.role === 'system' ? [next[0]] : [];
        const lastAlone = [...system, ...next.slice(lastStart)];
        if (over(lastAlone)) {
            next = shrinkTools(next, lastStart, next.length, opts.toolCap);
        }
    }
    let compactedDigest;
    if (over(next) && lastStart > 1) {
        compactedDigest = (0, clip_1.clipData)(digestOlder(next, lastStart), 6000);
        next = compactBefore(next, lastStart);
    }
    if (over(next) && lastStart > 0) {
        next = shrinkTools(next, lastStart, next.length, Math.max(400, Math.floor(opts.toolCap * 0.55)));
    }
    return compactedDigest ? { messages: next, compactedDigest } : { messages: next };
}
function tracesForPriorContext(traces, protocol) {
    const covered = protocolTurns(protocol);
    if (!covered.size)
        return traces;
    return traces.filter(trace => trace.turn === undefined || !covered.has(trace.turn));
}
//# sourceMappingURL=protocolHistory.js.map