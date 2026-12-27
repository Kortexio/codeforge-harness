"use strict";
/**
 * Per-session runtime for in-process multi-user / multi-session hosts.
 * homeRoot(), the vscode mock, hooks, and keyed stores read this context.
 * CODEFORGE_HOME remains the CLI fallback when no session is active.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSessionContext = getSessionContext;
exports.runWithSession = runWithSession;
exports.sessionScopeKey = sessionScopeKey;
exports.sessionHomeConfigured = sessionHomeConfigured;
exports.hostPolicy = hostPolicy;
exports.sessionBound = sessionBound;
exports.sessionBoundGet = sessionBoundGet;
const async_hooks_1 = require("async_hooks");
const ALS_KEY = Symbol.for('codeforge.sessionAls');
const als = new async_hooks_1.AsyncLocalStorage();
globalThis[ALS_KEY] = als;
function getSessionContext() {
    return als.getStore();
}
function runWithSession(ctx, fn) {
    return als.run(ctx, fn);
}
/** Empty when no session is active, so CLI / unit tests keep the process fallback. */
function sessionScopeKey() {
    const ctx = getSessionContext();
    if (!ctx?.home?.trim())
        return '';
    // Key by home + workspace. sessionId is assigned during open() and must not
    // change the slot after stores were initialized.
    return `${ctx.home}|${ctx.workspace || ''}`;
}
function sessionHomeConfigured() {
    return Boolean(getSessionContext()?.home?.trim() || process.env.CODEFORGE_HOME?.trim());
}
function hostPolicy() {
    return getSessionContext()?.hostPolicy?.trim() || process.env.CODEFORGE_HOST_POLICY?.trim() || '';
}
function sessionBound(slots, fallback, create, replace = false) {
    const key = sessionScopeKey();
    if (!key) {
        if (replace || fallback.value === undefined)
            fallback.value = create();
        return fallback.value;
    }
    if (replace || !slots.has(key))
        slots.set(key, create());
    const value = slots.get(key);
    fallback.value = value;
    return value;
}
function sessionBoundGet(slots, fallback) {
    const key = sessionScopeKey();
    if (!key)
        return fallback;
    return slots.has(key) ? slots.get(key) : undefined;
}
//# sourceMappingURL=sessionContext.js.map