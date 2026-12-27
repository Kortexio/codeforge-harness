"use strict";
/**
 * Factual tool list recorded when a turn is cancelled.
 * The next turn reads this from the session history.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatCancelledTurn = formatCancelledTurn;
exports.cancelledMessageForSession = cancelledMessageForSession;
function formatCancelledTurn(traces, turn) {
    const ran = traces.filter(t => t.turn === turn || (t.turn === undefined && turn === 0));
    if (!ran.length)
        return 'Cancelled.';
    const lines = ran.map(t => `- ${t.name}: ${t.success ? 'ran' : 'failed'}`);
    return ['Cancelled.', 'Tools this turn:', ...lines].join('\n');
}
function cancelledMessageForSession(session, turn) {
    if (!session)
        return 'Cancelled.';
    return formatCancelledTurn(session.toolTraces ?? [], turn);
}
//# sourceMappingURL=cancelTrace.js.map