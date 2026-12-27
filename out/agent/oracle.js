"use strict";
/**
 * Oracle: the workspace's own verification command decides when work is done.
 * The command is declared in `.CodeForge/oracle.json` — by the user, or by the agent after it
 * found how the project builds and tests. Nothing here knows a language or build tool:
 * a command is green when it exits 0.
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
exports.nodeOracleFs = exports.ORACLE_FILE = void 0;
exports.detectOracle = detectOracle;
exports.parseOracleConfig = parseOracleConfig;
exports.serializeOracleConfig = serializeOracleConfig;
exports.commandNotFound = commandNotFound;
exports.parseCompilerErrors = parseCompilerErrors;
exports.parseFailedTests = parseFailedTests;
exports.exitCodeOf = exitCodeOf;
exports.runOracle = runOracle;
exports.formatOracleResult = formatOracleResult;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
exports.ORACLE_FILE = '.CodeForge/oracle.json';
exports.nodeOracleFs = {
    exists: p => fs.existsSync(p),
    readText: p => {
        try {
            return fs.readFileSync(p, 'utf8');
        }
        catch {
            return undefined;
        }
    },
    list: p => {
        try {
            return fs.readdirSync(p);
        }
        catch {
            return [];
        }
    },
    isDir: p => {
        try {
            return fs.statSync(p).isDirectory();
        }
        catch {
            return false;
        }
    },
};
/** The declared verification for a workspace (`.CodeForge/oracle.json`), or undefined. */
function detectOracle(root, fsx) {
    if (!root)
        return undefined;
    const text = fsx.readText(path.join(root, exports.ORACLE_FILE));
    if (!text)
        return undefined;
    try {
        return parseOracleConfig(JSON.parse(text));
    }
    catch {
        return undefined;
    }
}
/** `{ commands: [...] }`, `{ command: "..." }` or `{ none: "reason" }`. */
function parseOracleConfig(raw) {
    if (!raw || typeof raw !== 'object')
        return undefined;
    const cfg = raw;
    const commands = Array.isArray(cfg.commands)
        ? cfg.commands.map(c => String(c).trim()).filter(Boolean)
        : typeof cfg.command === 'string' && cfg.command.trim()
            ? [cfg.command.trim()]
            : [];
    if (commands.length)
        return { commands };
    if (typeof cfg.none === 'string' && cfg.none.trim())
        return { commands: [], none: cfg.none.trim() };
    return undefined;
}
function serializeOracleConfig(cfg) {
    const body = cfg.commands.length ? { commands: cfg.commands } : { none: cfg.none ?? '' };
    return `${JSON.stringify(body, null, 2)}\n`;
}
/** The shell could not find the program (cmd.exe 9009, POSIX 127, PowerShell). */
function commandNotFound(shellOutput) {
    const exit = exitCodeOf(shellOutput);
    if (exit === 9009 || exit === 127)
        return true;
    if (/is not recognized as (?:an internal or external command|the name of a cmdlet)|: command not found|: not found$/im.test(shellOutput)) {
        return true;
    }
    // Localized cmd.exe (pt-BR). Accented letters may arrive clean (UTF-8), as
    // U+FFFD when OEM bytes are decoded as UTF-8, or as latin1 mojibake — the
    // accent-free stem "reconhecido como um comando" survives all three.
    if (/reconhecido\s+como\s+um\s+comando/i.test(shellOutput))
        return true;
    return false;
}
/**
 * Compiler-style errors, deduplicated. Two layouts cover most toolchains:
 * `file(line[,col]): error CODE: msg` and `file:line[:col]: error[CODE]: msg`.
 */
function parseCompilerErrors(output) {
    const errors = [];
    const seen = new Set();
    const push = (e) => {
        const key = `${e.file}:${e.line}:${e.code}:${e.msg}`;
        if (seen.has(key))
            return;
        seen.add(key);
        errors.push(e);
    };
    for (const raw of String(output || '').split(/\r?\n/)) {
        const line = raw.trim();
        const paren = /^(.+?)\((\d+)(?:,\d+)?\):\s*(?:fatal\s+)?error\s+([A-Za-z]+\d+):\s*(.+?)(?:\s+\[[^\]]+\])?$/.exec(line);
        if (paren) {
            push({ file: paren[1].replace(/\\/g, '/'), line: Number(paren[2]), code: paren[3], msg: paren[4].trim() });
            continue;
        }
        const colon = /^(.+?):(\d+)(?::\d+)?:\s*(?:fatal\s+)?error(?:\[([A-Za-z]*\d+)\])?:?\s*(.+)$/.exec(line);
        if (colon && !/^https?$/i.test(colon[1])) {
            push({ file: colon[1].replace(/\\/g, '/'), line: Number(colon[2]), code: colon[3] ?? '', msg: colon[4].trim() });
            continue;
        }
        const noFile = /^(?:(.+?)\s*:\s*)?error\s+([A-Z]+\d+):\s*(.+?)(?:\s+\[[^\]]+\])?$/.exec(line);
        if (noFile) {
            push({ file: (noFile[1] ?? '').replace(/\\/g, '/'), line: 0, code: noFile[2], msg: noFile[3].trim() });
        }
    }
    return errors;
}
/** Failed test names from common runner layouts (TAP, xUnit/NUnit, jest/vitest, pytest, go test). */
function parseFailedTests(output) {
    const text = String(output || '');
    const names = new Set();
    for (const m of text.matchAll(/^\s*Failed\s+([\w.`<>,]+(?:\([^)]*\))?)\s*\[/gm))
        names.add(m[1]);
    for (const m of text.matchAll(/^\s*not ok \d+ - (.+)$/gm))
        names.add(m[1].trim());
    for (const m of text.matchAll(/^\s*[✕×]\s+(.+?)(?:\s+\(\d+\s*ms\))?$/gm))
        names.add(m[1].trim());
    for (const m of text.matchAll(/^FAILED\s+(\S+::\S+)/gm))
        names.add(m[1]);
    for (const m of text.matchAll(/^\s*--- FAIL:\s+(\S+)/gm))
        names.add(m[1]);
    return [...names].slice(0, 30);
}
function exitCodeOf(shellOutput) {
    const m = /^exit\s+(\d+)/m.exec(shellOutput);
    return m ? Number(m[1]) : 0;
}
/** Run the configured commands in order, stopping at the first failure. */
async function runOracle(cfg, run) {
    const started = Date.now();
    const commands = [];
    let output = '';
    for (const command of cfg.commands) {
        commands.push(command);
        output = await run(command);
        const exit = exitCodeOf(output);
        if (exit !== 0) {
            return {
                ok: false,
                commands,
                errors: parseCompilerErrors(output),
                failedTests: parseFailedTests(output),
                output,
                durationMs: Date.now() - started,
            };
        }
    }
    return { ok: true, commands, errors: [], failedTests: [], output, durationMs: Date.now() - started };
}
/** Oracle result as the model sees it: status, parsed errors and failed tests, then the output. */
function formatOracleResult(r, reason) {
    const last = r.commands[r.commands.length - 1] ?? '';
    if (r.ok) {
        return `### Oracle (${reason}): GREEN\nRan: ${r.commands.join(' → ')}`;
    }
    const lines = [`### Oracle (${reason}): RED`, `Failed: ${last}`];
    if (r.errors.length) {
        lines.push(`Errors (${r.errors.length}):`);
        for (const e of r.errors.slice(0, 25)) {
            lines.push(`- ${e.file ? `${e.file}${e.line ? `:${e.line}` : ''} ` : ''}${e.code ? `${e.code} ` : ''}${e.msg}`);
        }
        if (r.errors.length > 25)
            lines.push(`…[+${r.errors.length - 25} errors omitted]`);
    }
    if (r.failedTests.length) {
        lines.push(`Failed tests (${r.failedTests.length}):`, ...r.failedTests.map(t => `- ${t}`));
    }
    if (!r.errors.length && !r.failedTests.length) {
        lines.push('Output:', r.output);
    }
    else if (r.failedTests.length) {
        const detail = /Error Message:[\s\S]{0,1500}/.exec(r.output)?.[0];
        if (detail)
            lines.push('First failure detail:', detail.trim());
        else
            lines.push('Output:', r.output);
    }
    return lines.join('\n');
}
//# sourceMappingURL=oracle.js.map