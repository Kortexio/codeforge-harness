"use strict";
/**
 * Step-1 prompt sizes. The cut waits until a live trace shows which part is largest.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.promptPartBreakdown = promptPartBreakdown;
function promptPartBreakdown(parts) {
    const other = parts.other ?? 0;
    const total = parts.system + parts.tools + parts.task + parts.priorTranscript + parts.sessionHistory + other;
    return { ...parts, other, total };
}
//# sourceMappingURL=promptParts.js.map