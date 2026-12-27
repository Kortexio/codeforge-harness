"use strict";
/**
 * Background shell jobs + await (Cursor AwaitShell parity, local).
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
exports.listBgJobs = listBgJobs;
exports.getBgJob = getBgJob;
exports.startBgShell = startBgShell;
exports.awaitBgShell = awaitBgShell;
exports.formatBgStart = formatBgStart;
const child_process_1 = require("child_process");
const path = __importStar(require("path"));
const runtime_1 = require("../sandbox/runtime");
const terminalSnapshots_1 = require("./terminalSnapshots");
const jobs = new Map();
let seq = 0;
function clip(s, max = 80_000) {
    return s.length <= max ? s : s.slice(0, max) + `\n…[clipped ${s.length - max} chars]`;
}
function listBgJobs() {
    return [...jobs.values()];
}
function getBgJob(id) {
    return jobs.get(id);
}
/** Start a cmd.exe job without blocking the agent loop. */
function startBgShell(command, cwd) {
    const id = `bg-${++seq}-${Date.now().toString(36)}`;
    const workDir = cwd && path.isAbsolute(cwd) ? cwd : cwd || process.cwd();
    const job = {
        id,
        command,
        cwd: workDir,
        startedAt: Date.now(),
        done: false,
        exitCode: null,
        stdout: '',
        stderr: '',
    };
    jobs.set(id, job);
    job.snapshotPath = (0, terminalSnapshots_1.terminalSnapshotPath)(workDir, id);
    const isWin = process.platform === 'win32';
    const cmd = isWin ? (0, runtime_1.cmdExeSpawn)(command) : undefined;
    const child = (0, child_process_1.spawn)(isWin ? 'cmd.exe' : '/bin/sh', isWin ? cmd.args : ['-lc', command], {
        cwd: workDir,
        windowsHide: true,
        ...(cmd ? { windowsVerbatimArguments: cmd.windowsVerbatimArguments } : {}),
        env: process.env,
    });
    job.pid = child.pid;
    const snap = () => ({
        workspaceRoot: workDir,
        id,
        pid: child.pid,
        cwd: workDir,
        command,
        started: new Date(job.startedAt).toISOString(),
        exitCode: job.exitCode,
        running: !job.done,
        output: job.stdout + (job.stderr ? `\n${job.stderr}` : ''),
    });
    child.stdout?.on('data', (b) => {
        job.stdout = clip(job.stdout + b.toString('utf8'));
        (0, terminalSnapshots_1.scheduleTerminalSnapshot)(snap());
    });
    child.stderr?.on('data', (b) => {
        job.stderr = clip(job.stderr + b.toString('utf8'));
        (0, terminalSnapshots_1.scheduleTerminalSnapshot)(snap());
    });
    child.on('error', err => {
        job.error = err.message;
        job.done = true;
        job.exitCode = 1;
        job.pid = child.pid;
        (0, terminalSnapshots_1.writeTerminalSnapshot)(snap());
    });
    child.on('close', code => {
        job.exitCode = code ?? 0;
        job.done = true;
        job.pid = child.pid;
        (0, terminalSnapshots_1.writeTerminalSnapshot)(snap());
    });
    // A background job must not keep the process alive after the agent returns
    // (headless runs otherwise sit until the bench timeout).
    child.unref();
    return job;
}
/**
 * Wait until the job finishes, the pattern matches output, or timeout.
 */
async function awaitBgShell(id, opts) {
    const job = jobs.get(id);
    if (!job) {
        return {
            id,
            done: true,
            exitCode: null,
            elapsedMs: 0,
            output: `Error: unknown background job "${id}"`,
        };
    }
    const timeout = Math.min(7140_000, Math.max(0, opts?.blockUntilMs ?? 30_000));
    const deadline = Date.now() + timeout;
    let re;
    if (opts?.pattern) {
        try {
            re = new RegExp(opts.pattern, 'm');
        }
        catch {
            return {
                id,
                done: job.done,
                exitCode: job.exitCode,
                elapsedMs: Date.now() - job.startedAt,
                output: `Error: invalid pattern: ${opts.pattern}`,
            };
        }
    }
    while (Date.now() < deadline) {
        const out = job.stdout + (job.stderr ? `\n${job.stderr}` : '');
        if (re && re.test(out)) {
            return {
                id,
                done: job.done,
                exitCode: job.exitCode,
                matched: true,
                elapsedMs: Date.now() - job.startedAt,
                output: clip(`matched pattern\nexit ${job.exitCode ?? '?'}\n${out}`, 24_000),
            };
        }
        if (job.done) {
            return {
                id,
                done: true,
                exitCode: job.exitCode,
                matched: re ? re.test(out) : undefined,
                elapsedMs: Date.now() - job.startedAt,
                output: clip(`exit ${job.exitCode ?? '?'}${job.error ? `\n${job.error}` : ''}\n${out}`, 24_000),
            };
        }
        await new Promise(r => setTimeout(r, 400));
    }
    const out = job.stdout + (job.stderr ? `\n${job.stderr}` : '');
    return {
        id,
        done: job.done,
        exitCode: job.exitCode,
        matched: re ? re.test(out) : undefined,
        elapsedMs: Date.now() - job.startedAt,
        output: clip(`still running after ${timeout}ms\npartial:\n${out || '(no output yet)'}`, 24_000),
    };
}
function formatBgStart(job) {
    return [
        `Background shell started: ${job.id}`,
        `cwd: ${job.cwd}`,
        `command: ${job.command}`,
        `Use await_shell with id="${job.id}" to poll or wait for a pattern.`,
        job.snapshotPath ? `Terminal snapshot: ${job.snapshotPath}` : '',
    ].join('\n');
}
//# sourceMappingURL=bgShell.js.map