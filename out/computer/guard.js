"use strict";
/**
 * Computer-use availability and the per-turn grant.
 * The per-turn grant is skipped when Allow all is on (see ApprovalPolicy.globalAllowAllEnabled).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isComputerTool = isComputerTool;
exports.isComputerInput = isComputerInput;
exports.computerChannelOpen = computerChannelOpen;
exports.computerUnavailableReason = computerUnavailableReason;
exports.computerInputBlockedReason = computerInputBlockedReason;
exports.computerTurnGranted = computerTurnGranted;
exports.grantComputerTurn = grantComputerTurn;
exports.clearComputerGrant = clearComputerGrant;
exports.setComputerGrantForTests = setComputerGrantForTests;
const agentPrefs_1 = require("../settings/agentPrefs");
const approvalDialog_1 = require("../ui/approvalDialog");
/** Turn ids granted this desktop session. Each run has its own id, so one run's grant never covers another. */
const grantedTurnIds = new Set();
function isComputerTool(name) {
    return name.trim().toLowerCase().startsWith('computer_');
}
/** Screen reads are allowed while an approval dialog is open; input is not. */
const COMPUTER_READS = new Set(['computer_screenshot', 'computer_ocr', 'computer_find_image']);
function isComputerInput(name) {
    const key = name.trim().toLowerCase();
    return key.startsWith('computer_') && !COMPUTER_READS.has(key);
}
function computerChannelOpen() {
    if (process.platform !== 'win32')
        return false;
    if (process.env.CODEFORGE_HEADLESS === '1' ||
        process.env.CODEFORGE_BENCH === '1' ||
        process.env.CI === 'true') {
        return false;
    }
    try {
        if ((0, agentPrefs_1.readAiPref)('computerInteractive', true) === false) {
            return false;
        }
    }
    catch {
        return false;
    }
    return true;
}
function computerUnavailableReason() {
    if (process.platform !== 'win32')
        return 'Not run: computer use is implemented on Windows only.';
    if (!computerChannelOpen()) {
        return 'Not run: computer use needs an interactive Windows desktop (disabled in headless/bench).';
    }
    return null;
}
function computerInputBlockedReason(name) {
    if (!isComputerInput(name))
        return null;
    if ((0, approvalDialog_1.isApprovalDialogOpen)()) {
        return 'Not run: computer input is paused while an approval dialog is open.';
    }
    return null;
}
function computerTurnGranted(turnId) {
    return grantedTurnIds.has(turnId);
}
function grantComputerTurn(turnId) {
    grantedTurnIds.add(turnId);
}
/** Drops one run's grant, or every grant when no turn id is given. */
function clearComputerGrant(turnId) {
    if (!turnId) {
        grantedTurnIds.clear();
        return;
    }
    grantedTurnIds.delete(turnId);
}
/** Test hook. */
function setComputerGrantForTests(turnId) {
    grantedTurnIds.clear();
    if (turnId)
        grantedTurnIds.add(turnId);
}
//# sourceMappingURL=guard.js.map