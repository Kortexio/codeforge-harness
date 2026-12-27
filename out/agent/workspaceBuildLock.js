"use strict";
/**
 * Verification runs (the oracle's build and test commands) take one lock per workspace, in order.
 * Two runs in the same project would otherwise build over each other's files; two projects do not wait.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.withWorkspaceBuildLock = withWorkspaceBuildLock;
const tails = new Map();
function keyFor(workspaceRoot) {
    return (workspaceRoot ?? '').replace(/\\/g, '/').toLowerCase();
}
function withWorkspaceBuildLock(workspaceRoot, run) {
    const key = keyFor(workspaceRoot);
    const previous = tails.get(key) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(run);
    tails.set(key, next.catch(() => undefined));
    return next;
}
//# sourceMappingURL=workspaceBuildLock.js.map