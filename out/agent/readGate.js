"use strict";
/**
 * Read-before-edit gate: pure decision + remedy formatting.
 * State is explicit (no module globals).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createReadGateState = createReadGateState;
exports.markReadThisTurn = markReadThisTurn;
exports.pathSeenBefore = pathSeenBefore;
exports.decideEditReadGate = decideEditReadGate;
exports.decideWriteReadGate = decideWriteReadGate;
exports.applyReadGateRemedy = applyReadGateRemedy;
const readMemory_1 = require("./readMemory");
const editTool_1 = require("./editTool");
function createReadGateState() {
    return {
        readThisTurn: new Set(),
        readPathsSeen: new Set(),
    };
}
function markReadThisTurn(state, pathKey) {
    const pk = (0, readMemory_1.canonicalizePathKey)(pathKey);
    if (!pk)
        return;
    state.readThisTurn.add(pk);
    state.readPathsSeen.add(pk);
}
function pathSeenBefore(state, pathKey) {
    const pk = (0, readMemory_1.canonicalizePathKey)(pathKey);
    if (!pk)
        return false;
    if (state.readPathsSeen.has(pk))
        return true;
    return [...state.readPathsSeen].some(k => k === pk || k.endsWith('/' + pk));
}
/**
 * Decide whether edit/apply_patch may proceed (must have read this turn).
 */
function decideEditReadGate(state, pathArg, fileText, oldString) {
    const pk = (0, readMemory_1.canonicalizePathKey)(pathArg);
    if (!pk || state.readThisTurn.has(pk)) {
        return { allow: true };
    }
    let excerpt = '';
    if (fileText !== undefined) {
        excerpt = oldString
            ? (0, editTool_1.closestWindow)(fileText, oldString, 15)
            : (0, editTool_1.numberedExcerpt)(fileText, 120);
    }
    return {
        allow: false,
        markPath: pk,
        excerpt,
        message: [
            'Not run: you must copy old_string from the file. Current contents (now marked as read this turn):',
            excerpt || '(file missing or unreadable)',
        ].join('\n'),
    };
}
/**
 * Decide whether write may overwrite a previously-seen file without a read this turn.
 */
function decideWriteReadGate(state, pathArg, fileText) {
    const pk = (0, readMemory_1.canonicalizePathKey)(pathArg);
    if (!pk)
        return { allow: true };
    const alreadySeen = pathSeenBefore(state, pk);
    if (!alreadySeen || state.readThisTurn.has(pk)) {
        return { allow: true };
    }
    const excerpt = fileText !== undefined ? (0, editTool_1.numberedExcerpt)(fileText, 120) : '';
    return {
        allow: false,
        markPath: pk,
        excerpt,
        message: [
            'Not run: this file was seen earlier but not read this turn. Current contents (now marked as read this turn):',
            excerpt || '(file missing or unreadable)',
            'Copy the parts you will keep, then call write again.',
        ].join('\n'),
    };
}
/** Apply a refuse decision: mark the path as read this turn. */
function applyReadGateRemedy(state, decision) {
    if (decision.allow)
        return;
    markReadThisTurn(state, decision.markPath);
}
//# sourceMappingURL=readGate.js.map