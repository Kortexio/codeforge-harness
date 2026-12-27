"use strict";
/**
 * Windows PowerShell 5.1 runner shared by computer use and system tools.
 * Scripts go through a temp .ps1 file so quoting never depends on the command line.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.psQuote = psQuote;
exports.psArray = psArray;
exports.windowsOnlyReason = windowsOnlyReason;
exports.runPowerShellScript = runPowerShellScript;
exports.cleanPowerShellError = cleanPowerShellError;
exports.runPowerShellText = runPowerShellText;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs/promises"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
/** Single-quoted PowerShell literal. Safe for any string value. */
function psQuote(value) {
    return `'${String(value).replace(/'/g, "''")}'`;
}
/** `@('a','b')` array literal. */
function psArray(values) {
    return `@(${values.map(psQuote).join(',')})`;
}
function windowsOnlyReason(feature) {
    if (process.platform === 'win32')
        return null;
    return `Not run: ${feature} is implemented on Windows only.`;
}
async function runPowerShellScript(script, opts = {}) {
    const file = path.join(os.tmpdir(), `cf-ps-${Date.now()}-${Math.random().toString(16).slice(2)}.ps1`);
    // BOM so Windows PowerShell 5.1 reads non-ASCII literals as UTF-8.
    const prelude = '$ErrorActionPreference = "Stop"\n[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n';
    await fs.writeFile(file, `\ufeff${prelude}${script}`, 'utf8');
    try {
        return await new Promise(resolve => {
            (0, child_process_1.execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], {
                timeout: opts.timeoutMs ?? 30_000,
                windowsHide: true,
                maxBuffer: 8_000_000,
                signal: opts.signal,
                encoding: 'utf8',
            }, (err, stdout, stderr) => {
                const e = err;
                const timedOut = !!e?.killed;
                const exitCode = e ? (typeof e.code === 'number' ? e.code : 1) : 0;
                resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? ''), exitCode, timedOut });
            });
        });
    }
    finally {
        await fs.unlink(file).catch(() => undefined);
    }
}
/** Strips the CLIXML/progress noise PowerShell writes to stderr. */
function cleanPowerShellError(stderr) {
    const text = stderr
        .replace(/#< CLIXML[\s\S]*?(?=<Objs|$)/g, '')
        .replace(/<Objs[\s\S]*?<\/Objs>/g, m => {
        const errs = [...m.matchAll(/<S S="Error">([\s\S]*?)<\/S>/g)].map(x => x[1]);
        return errs.join('');
    })
        .replace(/_x000D__x000A_/g, '\n')
        .replace(/\r/g, '')
        .split('\n')
        .map(l => l.trimEnd())
        .filter(l => l &&
        !/^\s*\+/.test(l) &&
        !/^\s*~+\s*$/.test(l) &&
        !/^At .*\.ps1:\d+ char:\d+$/.test(l) &&
        !/^\s+\w+Exception$/.test(l))
        .join('\n')
        .trim();
    return text.length > 1500 ? `${text.slice(0, 1500)}…` : text;
}
/** Runs a script and returns stdout, or an `Error: …` line with the PowerShell message. */
async function runPowerShellText(script, opts = {}) {
    const r = await runPowerShellScript(script, opts);
    if (r.timedOut)
        return `Error: timed out after ${Math.round((opts.timeoutMs ?? 30_000) / 1000)}s`;
    if (r.exitCode !== 0) {
        const msg = cleanPowerShellError(r.stderr) || r.stdout.trim() || `exit code ${r.exitCode}`;
        return `Error: ${msg}`;
    }
    return r.stdout.trim();
}
//# sourceMappingURL=powershell.js.map