"use strict";
/**
 * Sandbox runtime — shell isolation levels without Docker by default.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SANDBOX_LEVELS = void 0;
exports.cmdExeSpawn = cmdExeSpawn;
exports.isSandboxLevel = isSandboxLevel;
exports.hasShellChaining = hasShellChaining;
exports.scrubEnv = scrubEnv;
exports.isSafeLocalCommand = isSafeLocalCommand;
exports.isBlockedCommand = isBlockedCommand;
exports.pickSandboxLevel = pickSandboxLevel;
exports.resolveSandboxLevel = resolveSandboxLevel;
exports.runSandboxed = runSandboxed;
const child_process_1 = require("child_process");
const processKill_1 = require("./processKill");
const consoleDecode_1 = require("./consoleDecode");
const isolatedJail_1 = require("./isolatedJail");
const sessionContext_1 = require("../storage/sessionContext");
exports.SANDBOX_LEVELS = [
    'safe-local',
    'restricted',
    'isolated',
    'container',
    'unrestricted',
];
/**
 * cmd.exe spawn args that keep inner double quotes intact.
 * Without verbatim args Node escapes `"` as `\"`, which cmd passes through literally,
 * so `node -e "..."` evaluates a string literal and exits 0 without running anything.
 */
function cmdExeSpawn(command) {
    return { args: ['/d', '/s', '/c', `"${command}"`], windowsVerbatimArguments: true };
}
function isSandboxLevel(value) {
    return typeof value === 'string' && exports.SANDBOX_LEVELS.includes(value);
}
const SAFE_PREFIXES = [
    'git status',
    'git log',
    'git diff',
    'git branch',
    'git blame',
    'dotnet --info',
    'dotnet build',
    'dotnet test',
    'dotnet restore',
    'dotnet list',
    'npm --version',
    'npm test',
    'npm run',
    'node --version',
    'npx vitest',
    'npx jest',
    'npx tsc',
    'pytest',
    'python -m pytest',
    'cargo build',
    'cargo test',
    'cargo check',
    'go build',
    'go test',
    'go vet',
    'mvn test',
    'gradle test',
    'gradlew test',
    'dir',
    'ls',
    'echo',
    'type',
    'cat',
    'rg ',
    'findstr',
];
const BLOCKED_PATTERNS = [
    /\brm\s+-rf\s+(?:~|\.\.|[\\/])/i,
    /\brm\s+-rf\s+[\\/]/i,
    /\brd\s+\/s\b/i,
    /\brmdir\s+\/s\b/i,
    /\bremove-item\b[^\n\r;|&]*-recurse\b/i,
    /\bdel(?:ete)?\b(?:[^\n\r;|&]*\/[fqs]){2,}/i,
    /\bformat\s+[a-z]:/i,
    /\bshutdown\b/i,
    /\breg\s+delete\b/i,
    /\bcurl\s+.*\|\s*(sh|bash|powershell)/i,
    /\bwget\s+.*\|\s*(sh|bash)/i,
    /\bgit\s+reset\s+--hard\b/i,
    /\bgit\s+clean\b/i,
    /\bgit\s+checkout\s+--(?:\s|$)/i,
    /\bgit\s+restore\b/i,
    /\bgit\s+stash\s+drop\b/i,
];
const SHELL_CHAIN_RE = /(?:&&|\|\||\||;)/;
function hasShellChaining(command) {
    return SHELL_CHAIN_RE.test(command);
}
const SECRET_ENV_KEYS = [
    /api[_-]?key/i,
    /secret/i,
    /token/i,
    /password/i,
    /credential/i,
    /^AWS_/i,
    /^AZURE_/i,
    /^OPENAI_/i,
    /^ANTHROPIC_/i,
    /^GITHUB_TOKEN$/i,
];
function scrubEnv(env = process.env) {
    const out = {};
    for (const [k, v] of Object.entries(env)) {
        if (v === undefined)
            continue;
        if (SECRET_ENV_KEYS.some(re => re.test(k)))
            continue;
        out[k] = v;
    }
    // Keep PATH / system essentials
    for (const keep of ['PATH', 'Path', 'SystemRoot', 'USERPROFILE', 'HOME', 'TEMP', 'TMP', 'LANG']) {
        if (env[keep] !== undefined)
            out[keep] = env[keep];
    }
    return out;
}
function isSafeLocalCommand(command) {
    const c = command.trim().toLowerCase();
    return SAFE_PREFIXES.some(p => c.startsWith(p.toLowerCase()));
}
function isBlockedCommand(command) {
    for (const re of BLOCKED_PATTERNS) {
        if (re.test(command))
            return `Blocked by sandbox policy: ${re}`;
    }
    return undefined;
}
function pickSandboxLevel(_command, configured) {
    return configured ?? 'restricted';
}
/**
 * Resolve the effective sandbox level from `codeforge.ai.shellSandbox` only.
 * `fullAgentFreedom` always wins as unrestricted.
 */
function resolveSandboxLevel(command, opts) {
    if (opts?.fullFreedom && (0, sessionContext_1.hostPolicy)() !== 'managed-services')
        return 'unrestricted';
    const configured = isSandboxLevel(opts?.configured) ? opts.configured : 'restricted';
    return pickSandboxLevel(command, configured);
}
async function runSandboxed(opts) {
    const level = opts.level ?? 'restricted';
    const blocked = level === 'unrestricted' ? undefined : isBlockedCommand(opts.command);
    if (blocked && level !== 'container') {
        return {
            exitCode: 126,
            stdout: '',
            stderr: blocked,
            level,
        };
    }
    if (level === 'safe-local' && hasShellChaining(opts.command)) {
        return {
            exitCode: 126,
            stdout: '',
            stderr: 'safe-local refuses command chaining (&, &&, |, ;). Run one command at a time or use restricted+.',
            level,
        };
    }
    if (level === 'safe-local' && !isSafeLocalCommand(opts.command)) {
        return {
            exitCode: 126,
            stdout: '',
            stderr: `safe-local only allows known-safe commands; use restricted+. Got: ${opts.command.slice(0, 120)}`,
            level,
        };
    }
    if (level === 'container') {
        return runDocker(opts);
    }
    const isWin = process.platform === 'win32';
    const shell = opts.shell ?? (isWin ? 'cmd.exe' : '/bin/bash');
    const cmdDefault = isWin && !opts.shell && !opts.args ? cmdExeSpawn(opts.command) : undefined;
    const args = opts.args ?? cmdDefault?.args ?? (isWin ? ['/d', '/s', '/c', opts.command] : ['-lc', opts.command]);
    const env = level === 'unrestricted'
        ? { ...process.env, ...(opts.env ?? {}) }
        : scrubEnv({ ...process.env, ...(opts.env ?? {}) });
    const spawnOpts = {
        cwd: opts.cwd,
        env,
        windowsHide: true,
        ...(cmdDefault ? { windowsVerbatimArguments: true } : {}),
    };
    // isolated: real file jail. Missing helper fails closed — never restricted-as-isolated.
    if (level === 'isolated') {
        return (0, isolatedJail_1.runIsolatedJail)(opts, env, (jailShell, jailArgs, jailSpawn, jailLevel, jailOpts) => spawnOnce(jailShell, jailArgs, jailSpawn, jailLevel, jailOpts));
    }
    return spawnOnce(shell, args, spawnOpts, level, opts);
}
async function runDocker(opts) {
    const image = process.env.CODEFORGE_SANDBOX_IMAGE || 'node:20-alpine';
    const args = [
        'run',
        '--rm',
        '-v',
        `${opts.cwd}:/work`,
        '-w',
        '/work',
        image,
        'sh',
        '-lc',
        opts.command,
    ];
    try {
        return await spawnOnce('docker', args, { windowsHide: true }, 'container', opts);
    }
    catch (err) {
        return {
            exitCode: 127,
            stdout: '',
            stderr: `Docker unavailable (${err instanceof Error ? err.message : String(err)}). Use restricted/isolated instead.`,
            level: 'container',
        };
    }
}
function spawnOnce(shell, args, spawnOpts, level, opts) {
    const timeoutMs = opts.timeoutMs ?? 120_000;
    return new Promise(resolve => {
        const chunksOut = [];
        const chunksErr = [];
        let settled = false;
        const child = (0, child_process_1.spawn)(shell, args, spawnOpts);
        const finish = (exitCode, flags) => {
            if (settled)
                return;
            settled = true;
            opts.abortSignal?.removeEventListener('abort', onAbort);
            clearTimeout(timer);
            resolve({
                exitCode,
                stdout: chunksOut.join(''),
                stderr: chunksErr.join(''),
                level,
                aborted: flags?.aborted,
                timedOut: flags?.timedOut,
            });
        };
        const onAbort = () => {
            (0, processKill_1.killProcessTree)(child);
            finish(130, { aborted: true });
        };
        opts.abortSignal?.addEventListener('abort', onAbort);
        const timer = setTimeout(() => {
            (0, processKill_1.killProcessTree)(child);
            finish(124, { timedOut: true });
        }, timeoutMs);
        child.stdout?.on('data', (b) => {
            const s = (0, consoleDecode_1.decodeConsoleBuffer)(b);
            chunksOut.push(s);
            opts.onStdout?.(s);
        });
        child.stderr?.on('data', (b) => {
            const s = (0, consoleDecode_1.decodeConsoleBuffer)(b);
            chunksErr.push(s);
            opts.onStderr?.(s);
        });
        child.on('error', err => {
            chunksErr.push(err.message);
            finish(1);
        });
        child.on('close', code => finish(code ?? 1));
    });
}
//# sourceMappingURL=runtime.js.map