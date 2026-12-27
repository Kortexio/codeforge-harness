"use strict";
/**
 * Disk-only acceptance gate. Activates from harness state and files on disk,
 * never from a new request-text matcher.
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
exports.isEnvSecretPath = isEnvSecretPath;
exports.envReadRefusal = envReadRefusal;
exports.hasNonCardDocsSpec = hasNonCardDocsSpec;
exports.listWorkspaceTestFiles = listWorkspaceTestFiles;
exports.inspectAcceptanceDisk = inspectAcceptanceDisk;
exports.shouldActivateAcceptanceGate = shouldActivateAcceptanceGate;
exports.orchestrateCardsForTask = orchestrateCardsForTask;
exports.runWorkspaceCommand = runWorkspaceCommand;
exports.lockedCheckCommand = lockedCheckCommand;
exports.stackDefaultTestCommand = stackDefaultTestCommand;
exports.startVerificationCommands = startVerificationCommands;
exports.startTestsAreGreen = startTestsAreGreen;
exports.productionWriteRefusal = productionWriteRefusal;
exports.checksStillGreenRefusal = checksStillGreenRefusal;
exports.checksNotRunRefusal = checksNotRunRefusal;
exports.evaluateGateActivation = evaluateGateActivation;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const experimentLoop_1 = require("./experimentLoop");
const oracle_1 = require("./oracle");
const orchestrator_1 = require("./orchestrator");
const SKIP_DIRS = new Set(['node_modules', '.git', 'bin', 'obj', 'dist', 'out', 'coverage', '.codeforge']);
const CARD_MD = /^C\d+.*\.md$/i;
const LIST_ITEM = /^\s*(?:[-*]|\d+\.)\s+\S/;
function isEnvSecretPath(relOrAbs) {
    const base = path.basename(String(relOrAbs ?? '').replace(/\\/g, '/'));
    return base === '.env' || base.startsWith('.env.');
}
function envReadRefusal(relPath) {
    return `Not read: ${relPath} is an env file. Agent file tools do not read .env or .env.*.`;
}
function walkFiles(root, rel, out, depth) {
    if (depth > 8)
        return;
    let entries;
    try {
        entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
    }
    catch {
        return;
    }
    for (const entry of entries) {
        const child = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
            if (SKIP_DIRS.has(entry.name.toLowerCase()) || entry.name.startsWith('.'))
                continue;
            walkFiles(root, child, out, depth + 1);
            continue;
        }
        if (entry.isFile())
            out.push(child.replace(/\\/g, '/'));
    }
}
function markdownHasSpecShape(text) {
    if (!/^##\s+\S/m.test(text))
        return false;
    let items = 0;
    for (const line of text.split(/\r?\n/)) {
        if (LIST_ITEM.test(line))
            items += 1;
        if (items >= 3)
            return true;
    }
    return false;
}
/** Non-card markdown under docs/ with a ## heading and at least 3 list items. */
function hasNonCardDocsSpec(root) {
    if (!root)
        return false;
    const docs = path.join(root, 'docs');
    const files = [];
    walkFiles(docs, '', files, 0);
    for (const rel of files) {
        if (!/\.md$/i.test(rel))
            continue;
        const base = path.basename(rel);
        if (CARD_MD.test(base))
            continue;
        try {
            const text = fs.readFileSync(path.join(docs, rel), 'utf8');
            if (markdownHasSpecShape(text))
                return true;
        }
        catch {
            /* unreadable */
        }
    }
    return false;
}
function listWorkspaceTestFiles(root) {
    if (!root)
        return [];
    const files = [];
    walkFiles(root, '', files, 0);
    return files.filter(rel => (0, experimentLoop_1.isLockableCheckPath)(rel) && !rel.toLowerCase().startsWith('.codeforge/'));
}
const nodeOrchestratorFs = {
    list: p => {
        try {
            return fs.readdirSync(p);
        }
        catch {
            return [];
        }
    },
    readText: p => {
        try {
            return fs.readFileSync(p, 'utf8');
        }
        catch {
            return undefined;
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
function inspectAcceptanceDisk(root) {
    const lockPath = root ? path.join(root, '.CodeForge', 'loop', 'checks.lock') : '';
    return {
        hasLock: !!(lockPath && fs.existsSync(lockPath)),
        hasNonCardSpec: hasNonCardDocsSpec(root),
        cardCount: root ? (0, orchestrator_1.findCards)(root, nodeOrchestratorFs).length : 0,
        testFiles: listWorkspaceTestFiles(root),
    };
}
function shouldActivateAcceptanceGate(input) {
    if (!input.agentMode)
        return false;
    if (input.hasLock)
        return false;
    if (input.wroteLockableThisTurn)
        return false;
    if (input.orchestrateCards)
        return false;
    if (!input.startTestsGreen)
        return false;
    if (input.hasNonCardSpec)
        return false;
    return true;
}
function orchestrateCardsForTask(task, cardCount) {
    return (0, orchestrator_1.shouldOrchestrateCards)(task, cardCount, false);
}
function runWorkspaceCommand(root, command, timeoutMs = 60_000) {
    const isWin = process.platform === 'win32';
    const r = (0, child_process_1.spawnSync)(isWin ? 'cmd.exe' : '/bin/bash', isWin ? ['/d', '/s', '/c', command] : ['-lc', command], {
        cwd: root,
        encoding: 'utf8',
        timeout: timeoutMs,
        windowsHide: true,
        env: process.env,
    });
    const output = `${r.stdout ?? ''}${r.stderr ?? ''}`;
    if (r.error && r.error.code === 'ETIMEDOUT') {
        return { exitCode: 124, output: `${output}\n(timed out)` };
    }
    return { exitCode: r.status ?? 1, output };
}
function quoteArg(p) {
    return /\s/.test(p) ? `"${p.replace(/"/g, '\\"')}"` : p;
}
function nearestCsproj(root, relFile) {
    let dir = path.dirname(path.join(root, relFile));
    const stop = path.resolve(root);
    for (;;) {
        try {
            const hit = fs.readdirSync(dir).find(n => /\.csproj$/i.test(n));
            if (hit)
                return path.relative(root, path.join(dir, hit)).replace(/\\/g, '/');
        }
        catch {
            return undefined;
        }
        const parent = path.dirname(dir);
        if (parent === dir || path.resolve(dir) === stop)
            break;
        dir = parent;
    }
    return undefined;
}
/** Stack-derived command for locked test paths. Undefined when no command can be derived. */
function lockedCheckCommand(root, lockedPaths) {
    if (!root || !lockedPaths.length)
        return undefined;
    const tests = lockedPaths.map(experimentLoop_1.normalizeRelPath).filter(p => (0, experimentLoop_1.isLockableCheckPath)(p) && !p.toLowerCase().startsWith('.codeforge/'));
    if (!tests.length)
        return stackDefaultTestCommand(root);
    if (fs.existsSync(path.join(root, 'package.json'))) {
        return `node --test ${tests.map(quoteArg).join(' ')}`;
    }
    if (tests.some(t => /\.cs$/i.test(t)) || fs.readdirSync(root).some(n => /\.(sln|csproj)$/i.test(n))) {
        const projects = [...new Set(tests.map(t => nearestCsproj(root, t)).filter((p) => !!p))];
        if (projects.length === 1)
            return `dotnet test ${quoteArg(projects[0])}`;
        if (projects.length > 1)
            return projects.map(p => `dotnet test ${quoteArg(p)}`).join(' && ');
        return 'dotnet test';
    }
    if (fs.existsSync(path.join(root, 'Cargo.toml')))
        return 'cargo test';
    if (fs.existsSync(path.join(root, 'go.mod')))
        return 'go test ./...';
    if (fs.existsSync(path.join(root, 'pyproject.toml')) || fs.existsSync(path.join(root, 'requirements.txt'))) {
        return `python -m pytest ${tests.map(quoteArg).join(' ')}`;
    }
    return undefined;
}
function stackDefaultTestCommand(root) {
    if (!root)
        return undefined;
    const tests = listWorkspaceTestFiles(root);
    if (fs.existsSync(path.join(root, 'package.json'))) {
        try {
            const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
            if (pkg.scripts?.test)
                return 'npm test';
        }
        catch {
            /* fall through */
        }
        if (tests.length)
            return `node --test ${tests.map(quoteArg).join(' ')}`;
        return undefined;
    }
    if (fs.existsSync(path.join(root, 'Cargo.toml')))
        return 'cargo test';
    if (fs.existsSync(path.join(root, 'go.mod')))
        return 'go test ./...';
    if (fs.readdirSync(root).some(n => /\.(sln|csproj)$/i.test(n)) ||
        tests.some(t => /\.cs$/i.test(t))) {
        return 'dotnet test';
    }
    if (fs.existsSync(path.join(root, 'pyproject.toml')) || fs.existsSync(path.join(root, 'requirements.txt'))) {
        return tests.length ? 'python -m pytest' : undefined;
    }
    return undefined;
}
function startVerificationCommands(root) {
    if (!root)
        return [];
    const oracle = (0, oracle_1.detectOracle)(root, oracle_1.nodeOracleFs);
    if (oracle?.commands.length)
        return oracle.commands;
    if (oracle?.none)
        return [];
    const fallback = stackDefaultTestCommand(root);
    return fallback ? [fallback] : [];
}
/** True only when a recorded oracle or stack test command exists, test files exist, and every command exits 0. */
function startTestsAreGreen(root) {
    if (!root)
        return false;
    if (!listWorkspaceTestFiles(root).length && !(0, oracle_1.detectOracle)(root, oracle_1.nodeOracleFs)?.commands.length)
        return false;
    const commands = startVerificationCommands(root);
    if (!commands.length)
        return false;
    if (!listWorkspaceTestFiles(root).length)
        return false;
    for (const command of commands) {
        const r = runWorkspaceCommand(root, command);
        if (r.exitCode !== 0)
            return false;
    }
    return true;
}
function productionWriteRefusal(relPath) {
    return [
        `Not applied: ${relPath} is a production path, and this Agent turn has no locked acceptance checks.`,
        'Write lockable checks first (a test file or a file under .CodeForge/loop/).',
        'The harness runs those checks and locks them only after they fail against the current code.',
    ].join(' ');
}
function checksStillGreenRefusal(command) {
    return [
        `Checks ran (\`${command}\`) and passed against the current code, so they are not a spec.`,
        'Add a check that fails on the missing behavior, then the harness can lock it.',
    ].join(' ');
}
function checksNotRunRefusal() {
    return 'Not locked: no stack command could run the new checks. Finish stays blocked until a check command can be derived.';
}
function evaluateGateActivation(opts) {
    const disk = inspectAcceptanceDisk(opts.workspaceRoot);
    const startTestsGreen = opts.agentMode ? startTestsAreGreen(opts.workspaceRoot) : false;
    const active = shouldActivateAcceptanceGate({
        agentMode: opts.agentMode,
        hasLock: disk.hasLock,
        wroteLockableThisTurn: false,
        orchestrateCards: orchestrateCardsForTask(opts.task, disk.cardCount),
        startTestsGreen,
        hasNonCardSpec: disk.hasNonCardSpec,
    });
    return { active, disk, startTestsGreen };
}
//# sourceMappingURL=acceptanceGate.js.map