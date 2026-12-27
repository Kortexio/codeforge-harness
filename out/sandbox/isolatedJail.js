"use strict";
/**
 * Per-OS file jail for sandbox level `isolated`.
 * Missing helpers fail closed — never fall back to restricted while reporting isolated.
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
exports.commandOnPath = commandOnPath;
exports.isolatedHelperAvailable = isolatedHelperAvailable;
exports.runIsolatedJail = runIsolatedJail;
const child_process_1 = require("child_process");
const crypto_1 = require("crypto");
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const runtime_1 = require("./runtime");
function commandOnPath(bin) {
    const isWin = process.platform === 'win32';
    const r = (0, child_process_1.spawnSync)(isWin ? 'where' : 'which', [bin], { encoding: 'utf8', windowsHide: true });
    return r.status === 0 && Boolean((r.stdout || '').trim());
}
function isolatedHelperAvailable() {
    if (process.env.CODEFORGE_ISOLATED_DISABLE === '1')
        return false;
    if (process.platform === 'linux')
        return commandOnPath('bwrap');
    if (process.platform === 'darwin')
        return commandOnPath('sandbox-exec');
    if (process.platform === 'win32')
        return commandOnPath('powershell') || commandOnPath('powershell.exe');
    return false;
}
function refused(reason) {
    return {
        exitCode: 126,
        stdout: '',
        stderr: `isolated sandbox refused: ${reason}`,
        level: 'isolated',
    };
}
function listEnvFiles(root) {
    const out = [];
    const walk = (dir, depth) => {
        if (depth > 6)
            return;
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            if (entry.name === 'node_modules' || entry.name === '.git')
                continue;
            const abs = path.join(dir, entry.name);
            if (entry.isDirectory())
                walk(abs, depth + 1);
            else if (entry.isFile() && (entry.name === '.env' || entry.name.startsWith('.env.')))
                out.push(abs);
        }
    };
    walk(root, 0);
    return out;
}
function linuxBwrapArgs(cwd, command) {
    const args = [
        '--die-with-parent',
        '--new-session',
        '--unshare-all',
        '--ro-bind',
        '/usr',
        '/usr',
        '--ro-bind',
        '/bin',
        '/bin',
        ...(fs.existsSync('/usr/local') ? ['--ro-bind', '/usr/local', '/usr/local'] : []),
        ...(fs.existsSync('/opt') ? ['--ro-bind', '/opt', '/opt'] : []),
        ...(process.env.CODEFORGE_BROKER_SOCKET && fs.existsSync(process.env.CODEFORGE_BROKER_SOCKET)
            ? ['--bind', process.env.CODEFORGE_BROKER_SOCKET, process.env.CODEFORGE_BROKER_SOCKET]
            : []),
        '--dev',
        '/dev',
        '--proc',
        '/proc',
        '--tmpfs',
        '/tmp',
        '--bind',
        cwd,
        cwd,
        '--chdir',
        cwd,
    ];
    for (const extra of ['/lib', '/lib64', '/etc']) {
        if (fs.existsSync(extra))
            args.push('--ro-bind', extra, extra);
    }
    for (const envFile of listEnvFiles(cwd)) {
        args.push('--ro-bind', '/dev/null', envFile);
    }
    args.push('/bin/bash', '-lc', command);
    return args;
}
function macosProfile(cwd) {
    const escaped = cwd.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return [
        '(version 1)',
        '(deny default)',
        '(allow process*)',
        '(allow sysctl*)',
        '(allow mach*)',
        '(allow signal)',
        '(allow file-read*)',
        '(deny file-read* (regex #"\\.env"))',
        `(allow file-write* (subpath "${escaped}"))`,
        '(allow file-write* (subpath "/tmp"))',
        '(allow file-write* (subpath "/private/tmp"))',
        '(allow file-write-data (literal "/dev/null"))',
    ].join('\n');
}
/**
 * Windows cannot start a child with CreateProcessWithTokenW unless the caller
 * holds SeImpersonatePrivilege, which a normal desktop user does not.
 * The helper starts as the current user, lowers its own integrity to Low, then
 * runs the command. A Low process can write only Low-labeled paths, so the
 * workspace and a private temp dir are labeled Low for the duration of the run.
 */
function windowsJailScript() {
    return `
$ErrorActionPreference = 'Stop'
$cwd = $env:CF_JAIL_CWD
$command = $env:CF_JAIL_CMD
$jailTemp = $env:CF_JAIL_TMP
if (-not $cwd -or -not $command -or -not $jailTemp) {
  [Console]::Error.WriteLine('isolated sandbox refused: missing jail env')
  exit 126
}
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CfLowJail {
  const uint TOKEN_ADJUST_DEFAULT = 0x0080;
  const uint TOKEN_QUERY = 0x0008;
  const int TokenIntegrityLevel = 25;
  const int SE_GROUP_INTEGRITY = 0x20;
  [StructLayout(LayoutKind.Sequential)]
  public struct SID_AND_ATTRIBUTES { public IntPtr Sid; public int Attributes; }
  [StructLayout(LayoutKind.Sequential)]
  public struct TOKEN_MANDATORY_LABEL { public SID_AND_ATTRIBUTES Label; }
  [DllImport("advapi32.dll", SetLastError=true)]
  static extern bool OpenProcessToken(IntPtr h, uint access, out IntPtr token);
  [DllImport("advapi32.dll", SetLastError=true)]
  static extern bool SetTokenInformation(IntPtr token, int cls, ref TOKEN_MANDATORY_LABEL info, int len);
  [DllImport("advapi32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  static extern bool ConvertStringSidToSid(string sid, out IntPtr pSid);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  public static void DropToLow() {
    IntPtr token, sid;
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_DEFAULT | TOKEN_QUERY, out token))
      throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(), "OpenProcessToken");
    if (!ConvertStringSidToSid("S-1-16-4096", out sid))
      throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(), "ConvertStringSidToSid");
    var label = new TOKEN_MANDATORY_LABEL();
    label.Label.Sid = sid;
    label.Label.Attributes = SE_GROUP_INTEGRITY;
    if (!SetTokenInformation(token, TokenIntegrityLevel, ref label, Marshal.SizeOf(typeof(TOKEN_MANDATORY_LABEL))))
      throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(), "SetTokenInformation");
    CloseHandle(token);
  }
}
"@
try {
  [CfLowJail]::DropToLow()
} catch {
  $err = $_.Exception
  while ($err.InnerException) { $err = $err.InnerException }
  [Console]::Error.WriteLine('isolated sandbox refused: cannot lower integrity: ' + $err.Message)
  exit 126
}
$groups = & whoami.exe /groups | Out-String
if ($groups -notmatch 'S-1-16-4096') {
  [Console]::Error.WriteLine('isolated sandbox refused: process is not Low integrity')
  exit 126
}
$env:TEMP = $jailTemp
$env:TMP = $jailTemp
Set-Location -LiteralPath $cwd
$ErrorActionPreference = 'Continue'
cmd.exe /d /s /c $command
exit $LASTEXITCODE
`;
}
const windowsHolds = new Map();
function windowsKey(cwd) {
    return path.resolve(cwd).toLowerCase();
}
function windowsLockDir(cwd) {
    const hash = (0, crypto_1.createHash)('sha256').update(windowsKey(cwd)).digest('hex').slice(0, 16);
    return path.join(os.tmpdir(), `cf-isolated-lock-${hash}`);
}
function pidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0)
        return false;
    try {
        process.kill(pid, 0);
        return true;
    }
    catch {
        return false;
    }
}
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
function runIcacls(args) {
    const r = (0, child_process_1.spawnSync)('icacls', args, { encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) {
        const detail = `${r.stdout || ''}${r.stderr || ''}`.trim().slice(0, 240);
        throw new Error(detail || `icacls ${args.join(' ')} failed`);
    }
}
function labelTree(root, level) {
    runIcacls([root, '/setintegritylevel', `(OI)(CI)${level}`, '/T', '/C', '/Q']);
}
async function takeCrossProcessLock(lockDir) {
    const deadline = Date.now() + 120_000;
    for (;;) {
        try {
            fs.mkdirSync(lockDir);
            fs.writeFileSync(path.join(lockDir, 'pid'), String(process.pid), 'utf8');
            return;
        }
        catch {
            let owner = 0;
            try {
                owner = Number(fs.readFileSync(path.join(lockDir, 'pid'), 'utf8'));
            }
            catch {
                owner = 0;
            }
            if (!owner) {
                await sleep(50);
                try {
                    owner = Number(fs.readFileSync(path.join(lockDir, 'pid'), 'utf8'));
                }
                catch {
                    owner = 0;
                }
            }
            if (!owner || !pidAlive(owner)) {
                try {
                    fs.rmSync(lockDir, { recursive: true, force: true });
                }
                catch {
                    /* retry */
                }
                continue;
            }
            if (Date.now() > deadline) {
                throw new Error('another isolated command still holds this workspace');
            }
            await sleep(50);
        }
    }
}
function releaseCrossProcessLock(lockDir) {
    try {
        const owner = Number(fs.readFileSync(path.join(lockDir, 'pid'), 'utf8'));
        if (owner === process.pid)
            fs.rmSync(lockDir, { recursive: true, force: true });
    }
    catch {
        /* already released */
    }
}
function enqueueWindows(cwd, work) {
    const key = windowsKey(cwd);
    const hold = windowsHolds.get(key);
    const prev = hold?.queue ?? Promise.resolve();
    const next = prev.then(work, work);
    if (hold)
        hold.queue = next.then(() => undefined, () => undefined);
    return next;
}
async function acquireWindowsJail(cwd) {
    const key = windowsKey(cwd);
    let hold = windowsHolds.get(key);
    if (!hold) {
        hold = {
            refs: 0,
            denied: [],
            tmpDir: '',
            lockDir: windowsLockDir(cwd),
            queue: Promise.resolve(),
        };
        windowsHolds.set(key, hold);
    }
    await enqueueWindows(cwd, async () => {
        const current = windowsHolds.get(key);
        if (!current)
            throw new Error('isolated jail hold disappeared');
        if (current.refs === 0) {
            await takeCrossProcessLock(current.lockDir);
            try {
                const user = process.env.USERNAME
                    ? `${process.env.USERDOMAIN || '.'}\\${process.env.USERNAME}`
                    : '';
                const denied = [];
                if (user) {
                    for (const envFile of listEnvFiles(cwd)) {
                        runIcacls([envFile, '/deny', `${user}:(R)`]);
                        denied.push(envFile);
                    }
                }
                labelTree(cwd, 'L');
                const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-isolated-tmp-'));
                labelTree(tmpDir, 'L');
                current.denied = denied;
                current.tmpDir = tmpDir;
            }
            catch (err) {
                try {
                    labelTree(cwd, 'M');
                }
                catch {
                    /* best-effort restore */
                }
                releaseCrossProcessLock(current.lockDir);
                throw err;
            }
        }
        current.refs += 1;
    });
    const acquired = windowsHolds.get(key);
    if (!acquired || acquired.refs < 1)
        throw new Error('isolated jail was not acquired');
    return acquired;
}
async function releaseWindowsJail(cwd) {
    const key = windowsKey(cwd);
    await enqueueWindows(cwd, async () => {
        const current = windowsHolds.get(key);
        if (!current)
            return;
        current.refs = Math.max(0, current.refs - 1);
        if (current.refs > 0)
            return;
        const user = process.env.USERNAME
            ? `${process.env.USERDOMAIN || '.'}\\${process.env.USERNAME}`
            : '';
        for (const envFile of current.denied) {
            if (!user)
                continue;
            (0, child_process_1.spawnSync)('icacls', [envFile, '/remove:d', user], { windowsHide: true });
        }
        try {
            labelTree(cwd, 'M');
        }
        catch {
            /* best-effort restore */
        }
        if (current.tmpDir) {
            try {
                fs.rmSync(current.tmpDir, { recursive: true, force: true });
            }
            catch {
                /* ignore */
            }
        }
        releaseCrossProcessLock(current.lockDir);
        windowsHolds.delete(key);
    });
}
async function runWindowsJail(opts, env, spawnOnce) {
    const cwd = path.resolve(opts.cwd);
    let hold;
    try {
        hold = await acquireWindowsJail(cwd);
    }
    catch (err) {
        return refused(err instanceof Error ? err.message : String(err));
    }
    const script = path.join(os.tmpdir(), `cf-jail-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.ps1`);
    fs.writeFileSync(script, windowsJailScript(), 'utf8');
    try {
        const result = await spawnOnce('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], {
            cwd,
            env: {
                ...env,
                CF_JAIL_CWD: cwd,
                CF_JAIL_CMD: opts.command,
                CF_JAIL_TMP: hold.tmpDir,
                TEMP: hold.tmpDir,
                TMP: hold.tmpDir,
            },
            windowsHide: true,
        }, 'isolated', opts);
        if (result.exitCode === 126 && /isolated sandbox refused/i.test(result.stderr))
            return result;
        if (/cannot be loaded|is not recognized|AuthorizationManager/i.test(result.stderr) && result.exitCode !== 0) {
            return refused(`Windows jail helper failed: ${result.stderr.slice(0, 240)}`);
        }
        return result;
    }
    finally {
        try {
            fs.unlinkSync(script);
        }
        catch {
            /* ignore */
        }
        await releaseWindowsJail(cwd);
    }
}
async function runIsolatedJail(opts, env, spawnOnce) {
    if (!isolatedHelperAvailable()) {
        return refused(process.platform === 'linux'
            ? 'bwrap is not available'
            : process.platform === 'darwin'
                ? 'sandbox-exec is not available'
                : process.platform === 'win32'
                    ? 'PowerShell jail helper is not available'
                    : `no file jail for ${process.platform}`);
    }
    const cwd = path.resolve(opts.cwd);
    if (process.platform === 'linux') {
        return spawnOnce('bwrap', linuxBwrapArgs(cwd, opts.command), { cwd, env, windowsHide: true }, 'isolated', opts);
    }
    if (process.platform === 'darwin') {
        const profile = path.join(os.tmpdir(), `cf-sandbox-${process.pid}-${Date.now()}.sb`);
        fs.writeFileSync(profile, macosProfile(cwd), 'utf8');
        try {
            return await spawnOnce('sandbox-exec', ['-f', profile, '/bin/bash', '-lc', opts.command], { cwd, env, windowsHide: true }, 'isolated', opts);
        }
        finally {
            try {
                fs.unlinkSync(profile);
            }
            catch {
                /* ignore */
            }
        }
    }
    if (process.platform === 'win32') {
        return runWindowsJail(opts, env, spawnOnce);
    }
    return refused(`no file jail for ${process.platform}`);
}
void runtime_1.cmdExeSpawn;
//# sourceMappingURL=isolatedJail.js.map