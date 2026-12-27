"use strict";
/**
 * Sanity checks for weak-model mode resolution (run via ts-node or manual review).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.runWeakModelSelfCheck = runWeakModelSelfCheck;
const weakModelProfile_1 = require("./weakModelProfile");
function assert(cond, msg) {
    if (!cond)
        throw new Error(msg);
}
function runWeakModelSelfCheck() {
    assert((0, weakModelProfile_1.resolveWeakModelMode)('on') === 'on', 'on');
    assert((0, weakModelProfile_1.resolveWeakModelMode)('off') === 'off', 'off');
    assert((0, weakModelProfile_1.resolveWeakModelMode)('force') === 'on', 'legacy force → on');
    assert((0, weakModelProfile_1.resolveWeakModelMode)('auto') === 'off', 'legacy auto → off');
    assert((0, weakModelProfile_1.resolveWeakModelMode)(undefined) === 'off', 'default off');
    assert((0, weakModelProfile_1.resolveWeakModelMode)('garbage') === 'off', 'unknown → off');
    assert((0, weakModelProfile_1.isWeakModel)({ modelId: 'bonsai-2-27b' }, 'off') === false, 'off ignores size');
    assert((0, weakModelProfile_1.isWeakModel)({ modelId: 'gpt-4o' }, 'on') === true, 'on ignores strong name');
    assert((0, weakModelProfile_1.isWeakModel)({}, 'on') === true, 'on with empty hints');
}
//# sourceMappingURL=weakModelProfile.selfcheck.js.map