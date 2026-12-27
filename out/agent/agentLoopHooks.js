"use strict";
/**
 * Plano B seams for the CodeForge loop. `prepareAgentRound` runs before each model
 * request (steering already queued, then the same history sanitize as before).
 * `finishAgentTurn` is the finish gate's continue/end answer. Abort stays outside.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TERMINAL_TOOLS = exports.PARALLEL_READ_TOOLS = void 0;
exports.shouldRetryTransientLlm = shouldRetryTransientLlm;
exports.prepareAgentRound = prepareAgentRound;
exports.finishAgentTurn = finishAgentTurn;
exports.batchRunsInParallel = batchRunsInParallel;
exports.batchTerminates = batchTerminates;
/** One retry for 502 / aborted stream when the person did not cancel. Overflow is separate. */
function shouldRetryTransientLlm(input) {
    if (input.userCancelled || input.userAborted || input.alreadyRetried || input.isOverflow) {
        return false;
    }
    if (input.status === 502)
        return true;
    return /\b(aborted|ECONNRESET|socket hang up|network)\b/i.test(input.errText);
}
function prepareAgentRound(input) {
    const notes = input.drainSteering?.() ?? [];
    for (const text of notes) {
        if (!text.trim())
            continue;
        input.messages.push({ role: 'user', content: text });
    }
    return { messages: input.messages, outbound: input.sanitize(input.messages, input.keepReasoning) };
}
/** `continue` means the finish gate refused; `end` means the prose reply may close the turn. */
function finishAgentTurn(input) {
    return input.refuseDiag ? 'continue' : 'end';
}
/** Tools that may run together. One mutating or approval-gated call makes the whole batch sequential. */
exports.PARALLEL_READ_TOOLS = new Set(['read', 'search', 'list']);
function batchRunsInParallel(names, needsApproval) {
    if (!names.length)
        return false;
    return names.every(name => exports.PARALLEL_READ_TOOLS.has(name) && !needsApproval(name));
}
/** Final actions. A batch of only these skips the next model round. */
exports.TERMINAL_TOOLS = new Set(['update_status']);
function batchTerminates(names) {
    return names.length > 0 && names.every(name => exports.TERMINAL_TOOLS.has(name));
}
//# sourceMappingURL=agentLoopHooks.js.map