"use strict";
/**
 * Terminate a spawned process and its children (Windows job tree via taskkill).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.killProcessTree = killProcessTree;
const child_process_1 = require("child_process");
function killProcessTree(child) {
    if (!child.pid) {
        try {
            child.kill();
        }
        catch {
            /* ignore */
        }
        return;
    }
    if (process.platform === 'win32') {
        (0, child_process_1.execFile)('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {
            /* best-effort */
        });
        return;
    }
    try {
        child.kill('SIGTERM');
    }
    catch {
        try {
            child.kill();
        }
        catch {
            /* ignore */
        }
    }
}
//# sourceMappingURL=processKill.js.map