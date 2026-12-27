"use strict";
/**
 * Session goal persisted until oracle evidence marks it done, or the reopen cap marks it blocked.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeGoal = normalizeGoal;
exports.formatGoalPrompt = formatGoalPrompt;
exports.applyGoalToTask = applyGoalToTask;
function normalizeGoal(raw) {
    if (!raw || typeof raw !== 'object')
        return undefined;
    const rec = raw;
    const text = String(rec.text ?? '').trim();
    if (!text)
        return undefined;
    const status = rec.status === 'done' ? 'done' : rec.status === 'blocked' ? 'blocked' : 'open';
    return { text, status };
}
function formatGoalPrompt(goal) {
    if (!goal || goal.status !== 'open' || !goal.text.trim())
        return '';
    return `Active goal (keep working until the harness closes it on a green oracle):\n${goal.text.trim()}`;
}
function applyGoalToTask(task, goal) {
    const block = formatGoalPrompt(goal);
    if (!block)
        return task;
    return `${block}\n\n${task}`;
}
//# sourceMappingURL=sessionGoal.js.map