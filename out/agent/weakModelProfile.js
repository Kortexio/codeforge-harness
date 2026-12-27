"use strict";
/**
 * Legacy weakModelMode setting helpers + migration to per-model contractClass.
 * Prefer ModelProfile.contractClass + resolveContractClass for new code.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isWeakModel = isWeakModel;
exports.resolveWeakModelMode = resolveWeakModelMode;
exports.legacyWeakModeToContractClass = legacyWeakModeToContractClass;
const modelProfile_1 = require("./modelProfile");
/**
 * Whether the weak-model harness is active for this run.
 * Hints are ignored; only `mode` matters (kept for call-site compatibility).
 * @deprecated Prefer resolveContractClass on the model profile.
 */
function isWeakModel(_hints = {}, mode = 'off') {
    return mode === 'on';
}
/**
 * Normalize legacy setting / values.
 * - `on` and legacy `force` → on
 * - everything else (including legacy `auto`) → off
 * @deprecated Prefer resolveContractClassChoice / ModelProfile.contractClass.
 */
function resolveWeakModelMode(raw) {
    const v = String(raw ?? 'off').toLowerCase();
    if (v === 'on' || v === 'force')
        return 'on';
    return 'off';
}
/**
 * Map a legacy weakModelMode value onto a per-model contractClass choice.
 * on/force → weak; off/auto/other → auto.
 */
function legacyWeakModeToContractClass(raw) {
    return (0, modelProfile_1.resolveContractClassChoice)(raw === 'on' || raw === 'force' ? 'weak' : 'auto');
}
//# sourceMappingURL=weakModelProfile.js.map