"use strict";
/**
 * Cursor-like agent hooks (minimal).
 *
 * Project: {workspace}/.CodeForge/hooks.json + hooks/*
 * User:    ~/.CodeForge/hooks.json + hooks/*
 *
 * Events: preToolUse, beforeShellExecution
 * Handlers: type "command" — script gets JSON on stdin, returns JSON on stdout.
 * Fail-open: errors / missing scripts allow the tool.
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
exports.runAgentHooks = runAgentHooks;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs/promises"));
const processKill_1 = require("../sandbox/processKill");
const hooksShellQuote_1 = require("./hooksShellQuote");
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const vscode = __importStar(require("vscode"));
async function runAgentHooks(event, payload, log) {
    const configs = await loadHookConfigs();
    const handlers = configs.flatMap(c => c.hooks?.[event] ?? []);
    if (!handlers.length) {
        return { permission: 'allow' };
    }
    const full = { event, ...payload };
    for (const h of handlers) {
        if (h.matcher) {
            try {
                const rx = new RegExp(h.matcher, 'i');
                const subject = event === 'beforeShellExecution'
                    ? String(payload.command ?? payload.args.command ?? '')
                    : payload.tool;
                if (!rx.test(subject))
                    continue;
            }
            catch {
                log?.(`[hooks] invalid matcher: ${h.matcher}`);
                continue;
            }
        }
        const result = await runCommandHook(h, full, log);
        if (result.permission === 'deny') {
            return result;
        }
    }
    return { permission: 'allow' };
}
async function loadHookConfigs() {
    const paths = [path.join(os.homedir(), '.CodeForge', 'hooks.json')];
    const ws = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (ws) {
        paths.push(path.join(ws, '.CodeForge', 'hooks.json'));
    }
    const out = [];
    for (const p of paths) {
        try {
            const raw = await fs.readFile(p, 'utf8');
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                out.push(parsed);
            }
        }
        catch {
            /* missing / invalid — skip */
        }
    }
    return out;
}
async function runCommandHook(hook, payload, log) {
    const cwd = payload.workspaceRoot ||
        vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ||
        os.homedir();
    const timeoutMs = hook.timeoutMs ?? 15_000;
    const args = (hook.args ?? []).map(a => a.replace(/^\.\//, path.join(cwd, '.CodeForge') + path.sep).replace(/\\/g, path.sep));
    const scriptPath = resolveHookScriptPath(hook.command, args, cwd);
    if (scriptPath) {
        try {
            await fs.access(scriptPath);
        }
        catch {
            log?.(`[hooks] missing hook script (${payload.event}): ${scriptPath} — fail-open`);
            return { permission: 'allow' };
        }
    }
    return new Promise(resolve => {
        let settled = false;
        const finish = (r) => {
            if (settled)
                return;
            settled = true;
            resolve(r);
        };
        let child;
        try {
            const quotedArgs = args.map(hooksShellQuote_1.quoteShellArg);
            const cmdline = [hook.command, ...quotedArgs].join(' ');
            child = (0, child_process_1.spawn)(cmdline, [], {
                cwd,
                shell: true,
                windowsHide: true,
                env: { ...process.env, CODEFORGE_HOOK_EVENT: payload.event },
            });
        }
        catch (err) {
            log?.(`[hooks] spawn failed (${payload.event}): ${err instanceof Error ? err.message : String(err)}`);
            finish({ permission: 'allow' });
            return;
        }
        let stdout = '';
        let stderr = '';
        child.stdout?.on('data', (d) => {
            stdout += d.toString('utf8');
        });
        child.stderr?.on('data', (d) => {
            stderr += d.toString('utf8');
        });
        const timer = setTimeout(() => {
            (0, processKill_1.killProcessTree)(child);
            log?.(`[hooks] timeout ${payload.event} (${timeoutMs}ms) — fail-open`);
            finish({ permission: 'allow' });
        }, timeoutMs);
        child.on('error', err => {
            clearTimeout(timer);
            log?.(`[hooks] error ${payload.event}: ${err.message} — fail-open`);
            finish({ permission: 'allow' });
        });
        child.on('close', code => {
            clearTimeout(timer);
            if (stderr.trim()) {
                log?.(`[hooks] ${payload.event} stderr: ${stderr.trim().slice(0, 200)}`);
            }
            const parsed = parseHookStdout(stdout);
            if (!parsed) {
                if (code && code !== 0) {
                    log?.(`[hooks] ${payload.event} exit ${code} without JSON — fail-open`);
                }
                finish({ permission: 'allow' });
                return;
            }
            // Cursor-like: deny | ask | continue:false → block (fail-closed only on explicit deny).
            const denied = parsed.permission === 'deny' ||
                parsed.permission === 'ask' ||
                parsed.continue === false;
            finish({
                permission: denied ? 'deny' : 'allow',
                userMessage: typeof parsed.userMessage === 'string'
                    ? parsed.userMessage
                    : typeof parsed.message === 'string'
                        ? parsed.message
                        : undefined,
            });
        });
        try {
            child.stdin?.write(JSON.stringify(payload));
            child.stdin?.end();
        }
        catch {
            /* ignore */
        }
    });
}
function resolveHookScriptPath(command, args, cwd) {
    const scriptExt = /\.(js|mjs|cjs|ts|ps1|cmd|bat|sh)$/i;
    if (args[0]) {
        const p = path.isAbsolute(args[0]) ? args[0] : path.join(cwd, args[0]);
        if (scriptExt.test(p) || args[0].includes(path.sep))
            return p;
    }
    if (scriptExt.test(command) || command.includes(path.sep)) {
        return path.isAbsolute(command) ? command : path.join(cwd, command);
    }
    return undefined;
}
function parseHookStdout(stdout) {
    const text = stdout.trim();
    if (!text)
        return undefined;
    try {
        return JSON.parse(text);
    }
    catch {
        // last JSON object in output
        const start = text.lastIndexOf('{');
        const end = text.lastIndexOf('}');
        if (start >= 0 && end > start) {
            try {
                return JSON.parse(text.slice(start, end + 1));
            }
            catch {
                return undefined;
            }
        }
        return undefined;
    }
}
//# sourceMappingURL=hooksRunner.js.map