"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXPLORE_CAP_REFUSAL = void 0;
exports.exploreCapEnabled = exploreCapEnabled;
exports.createExploreCap = createExploreCap;
/**
 * Consecutive explore-only tools without an effectful step.
 * On for the weak harness; otherwise only when the model profile sets `loop.exploreCap`
 * (measured by calibrate). There is no global explore budget.
 */
const loopDetector_1 = require("./loopDetector");
function exploreCapEnabled(weakHarness, profile) {
    return weakHarness || profile.loop?.exploreCap === true;
}
function createExploreCap(opts) {
    const limit = Math.max(2, Math.floor(opts.limit ?? 8));
    const refuseAfter = Math.max(1, Math.floor(opts.refuseAfter ?? 4));
    let streak = 0;
    let escalated = false;
    return {
        onTool(name, effectful) {
            if (!opts.enabled)
                return 'ok';
            if (effectful) {
                streak = 0;
                return 'ok';
            }
            // Non-explore tools (think, skill, …) neither count nor reset the streak.
            if (!(0, loopDetector_1.isExploreToolName)(name))
                return 'ok';
            streak += 1;
            if (streak < limit)
                return 'ok';
            if (!escalated) {
                escalated = true;
                return 'escalate';
            }
            if (streak >= limit + refuseAfter)
                return 'refuse';
            return 'ok';
        },
        streak() {
            return streak;
        },
        shouldRefuse() {
            return opts.enabled && streak >= limit + refuseAfter;
        },
        reset() {
            streak = 0;
            escalated = false;
        },
    };
}
exports.EXPLORE_CAP_REFUSAL = [
    'Not run: too many consecutive explore-only tools without a change or verify step.',
    'Call edit/write/shell (or another effectful tool), or reply blocked: <reason>.',
].join('\n');
//# sourceMappingURL=exploreCap.js.map