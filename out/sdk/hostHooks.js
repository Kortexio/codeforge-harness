"use strict";
/**
 * Host callbacks for a UI-less SDK. ChatSession installs them for the turn.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.setHostHooks = setHostHooks;
exports.getHostHooks = getHostHooks;
exports.clearHostHooks = clearHostHooks;
const sessionContext_1 = require("../storage/sessionContext");
let hooks = {};
function setHostHooks(next) {
    const session = (0, sessionContext_1.getSessionContext)();
    if (session)
        session.hooks = next;
    else
        hooks = next;
}
function getHostHooks() {
    const fromSession = (0, sessionContext_1.getSessionContext)()?.hooks;
    return fromSession ?? hooks;
}
function clearHostHooks() {
    const session = (0, sessionContext_1.getSessionContext)();
    if (session)
        session.hooks = {};
    else
        hooks = {};
}
//# sourceMappingURL=hostHooks.js.map