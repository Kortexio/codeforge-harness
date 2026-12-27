"use strict";
/**
 * Multi-step checklist for the agent (TodoWrite parity).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTodos = getTodos;
exports.formatTodos = formatTodos;
exports.writeTodos = writeTodos;
const bySession = new Map();
function key(sessionId) {
    return sessionId?.trim() || 'default';
}
function getTodos(sessionId) {
    return [...(bySession.get(key(sessionId)) ?? [])];
}
function formatTodos(sessionId) {
    const todos = getTodos(sessionId);
    if (!todos.length)
        return '(no todos)';
    return todos.map(t => `- [${t.status}] ${t.id}: ${t.content}`).join('\n');
}
/**
 * Merge/replace todos. When `merge` is false, replaces the whole list.
 */
function writeTodos(sessionId, todos, opts) {
    const sid = key(sessionId);
    const merge = opts?.merge !== false;
    const prev = merge ? [...(bySession.get(sid) ?? [])] : [];
    const byId = new Map(prev.map(t => [t.id, t]));
    let i = 0;
    for (const raw of todos) {
        const content = String(raw.content ?? '').trim();
        if (!content)
            continue;
        const id = String(raw.id ?? '').trim() || `t${++i}`;
        const status = (raw.status ?? byId.get(id)?.status ?? 'pending');
        byId.set(id, { id, content, status });
    }
    const next = [...byId.values()];
    bySession.set(sid, next);
    return next;
}
//# sourceMappingURL=todoStore.js.map