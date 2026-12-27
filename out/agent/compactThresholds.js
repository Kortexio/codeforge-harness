"use strict";
/**
 * Compact rungs as a fraction of num_ctx (the server context window).
 * Hard compact is 90% of that window — not 90% of the prompt budget after
 * subtracting a completion reserve (that fired near half of an 80k slot).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.compactTokenThreshold = compactTokenThreshold;
exports.midCompactTokenThreshold = midCompactTokenThreshold;
exports.softCompactTokenThreshold = softCompactTokenThreshold;
function compactTokenThreshold(budget) {
    return Math.floor(budget * 0.9);
}
function midCompactTokenThreshold(budget) {
    return Math.floor(budget * 0.84);
}
function softCompactTokenThreshold(budget) {
    return Math.floor(budget * 0.78);
}
//# sourceMappingURL=compactThresholds.js.map