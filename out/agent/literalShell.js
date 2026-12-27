"use strict";
/**
 * Run a literal /shell command in the workspace and return combined output.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.runLiteralShell = runLiteralShell;
const child_process_1 = require("child_process");
function runLiteralShell(command, cwd, timeoutMs = 120_000) {
    const cmd = command.trim();
    if (!cmd) {
        return Promise.resolve({ code: 1, output: 'Error: /shell needs a command.' });
    }
    return new Promise(resolve => {
        const child = (0, child_process_1.spawn)(cmd, {
            cwd,
            shell: true,
            windowsHide: true,
        });
        let output = '';
        const take = (chunk) => {
            output += String(chunk);
            if (output.length > 80_000)
                output = output.slice(0, 80_000) + '\n…[clipped]';
        };
        child.stdout?.on('data', take);
        child.stderr?.on('data', take);
        const timer = setTimeout(() => {
            child.kill();
            resolve({ code: null, output: `${output}\nError: /shell timed out after ${timeoutMs}ms`.trim() });
        }, timeoutMs);
        child.on('error', err => {
            clearTimeout(timer);
            resolve({ code: 1, output: `Error: ${err.message}` });
        });
        child.on('close', code => {
            clearTimeout(timer);
            resolve({ code, output: output.trim() || `(exit ${code ?? 'null'})` });
        });
    });
}
//# sourceMappingURL=literalShell.js.map