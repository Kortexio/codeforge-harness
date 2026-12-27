"use strict";
/**
 * The installed editor's process.execPath is CodeForge.exe, not node.
 * Benchmarks spawn that binary, so the child must run as Node.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isNodeBinary = isNodeBinary;
exports.benchProcessEnv = benchProcessEnv;
function isNodeBinary(execPath) {
    return /[/\\]node(\.exe)?$/i.test(execPath);
}
function benchProcessEnv(base, execPath, extra) {
    const env = { ...base, ...extra };
    if (!isNodeBinary(execPath)) {
        env.ELECTRON_RUN_AS_NODE = '1';
    }
    return env;
}
//# sourceMappingURL=benchSpawn.js.map