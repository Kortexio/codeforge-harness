"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.quoteShellArg = quoteShellArg;
/** Quote one argument for shell:true spawn (Windows-safe). */
function quoteShellArg(arg) {
    if (!/[\s"&|<>^()]/.test(arg))
        return arg;
    if (process.platform === 'win32') {
        return `"${arg.replace(/"/g, '""')}"`;
    }
    return `'${arg.replace(/'/g, `'\\''`)}'`;
}
//# sourceMappingURL=hooksShellQuote.js.map