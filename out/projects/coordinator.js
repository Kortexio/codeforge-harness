"use strict";
/**
 * Local Projects coordinator: confirmed threads, worktrees, harness file copy, merge.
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
exports.projectsDir = projectsDir;
exports.writeProjectPlan = writeProjectPlan;
exports.readProjectPlan = readProjectPlan;
exports.proposeThreads = proposeThreads;
exports.confirmPlan = confirmPlan;
exports.createThreadWorktree = createThreadWorktree;
exports.mergeThreadDiffs = mergeThreadDiffs;
exports.runWorkspaceOracle = runWorkspaceOracle;
exports.startConfirmedThreads = startConfirmedThreads;
exports.finishConfirmedPlan = finishConfirmedPlan;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const oracle_1 = require("../agent/oracle");
const copyHarnessFiles_1 = require("../worker/copyHarnessFiles");
const paths_1 = require("../storage/paths");
function projectsDir(workspace) {
    return path.join((0, paths_1.homeRoot)(), 'projects', (0, paths_1.workspaceHash)(workspace), 'coordinator');
}
function writeProjectPlan(plan) {
    const dir = projectsDir(plan.workspace);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${plan.id}.json`), `${JSON.stringify(plan, null, 2)}\n`, 'utf8');
}
function readProjectPlan(workspace, id) {
    try {
        return JSON.parse(fs.readFileSync(path.join(projectsDir(workspace), `${id}.json`), 'utf8'));
    }
    catch {
        return undefined;
    }
}
function proposeThreads(objective, titles) {
    return titles
        .map(title => title.trim())
        .filter(Boolean)
        .map((title, index) => ({
        id: `t${index + 1}`,
        title,
        folder: '',
        status: 'proposed',
    }));
}
function confirmPlan(plan) {
    return {
        ...plan,
        confirmed: true,
        threads: plan.threads.map(thread => ({ ...thread, status: 'confirmed' })),
    };
}
function createThreadWorktree(workspace, threadId) {
    const folder = path.join(projectsDir(workspace), 'worktrees', threadId);
    fs.mkdirSync(path.dirname(folder), { recursive: true });
    if (fs.existsSync(folder)) {
        (0, copyHarnessFiles_1.copyHarnessFiles)(workspace, folder);
        return folder;
    }
    if (fs.existsSync(path.join(workspace, '.git'))) {
        const added = (0, child_process_1.spawnSync)('git', ['worktree', 'add', '--detach', folder, 'HEAD'], {
            cwd: workspace,
            encoding: 'utf8',
            windowsHide: true,
        });
        if (added.status !== 0) {
            throw new Error((added.stderr || added.stdout || 'git worktree add failed').trim());
        }
    }
    else {
        fs.cpSync(workspace, folder, { recursive: true });
    }
    (0, copyHarnessFiles_1.copyHarnessFiles)(workspace, folder);
    return folder;
}
function mergeThreadDiffs(workspace, threads) {
    const owners = new Map();
    const changes = new Map();
    for (const thread of threads) {
        for (const change of listThreadChanges(thread.folder, workspace)) {
            const list = owners.get(change.rel) ?? [];
            list.push(thread.id);
            owners.set(change.rel, list);
            changes.set(`${thread.id}:${change.rel}`, change);
        }
    }
    const merged = [];
    const conflicts = [];
    for (const [rel, threadIds] of owners) {
        if (threadIds.length > 1) {
            conflicts.push({ path: rel, threads: threadIds });
            continue;
        }
        const change = changes.get(`${threadIds[0]}:${rel}`);
        if (!change)
            continue;
        const dest = path.join(workspace, rel);
        if (change.kind === 'delete') {
            fs.rmSync(dest, { force: true });
        }
        else if (change.body !== undefined) {
            fs.mkdirSync(path.dirname(dest), { recursive: true });
            fs.writeFileSync(dest, change.body, 'utf8');
        }
        merged.push(rel);
    }
    return { merged, conflicts };
}
function runWorkspaceOracle(workspace) {
    const oracle = (0, oracle_1.detectOracle)(workspace, oracle_1.nodeOracleFs);
    if (!oracle) {
        return { ok: false, log: 'NotRun: no oracle.json on the integrated tree' };
    }
    if (oracle.none) {
        return { ok: true, log: `oracle none: ${oracle.none}` };
    }
    let log = '';
    for (const command of oracle.commands) {
        const ran = (0, child_process_1.spawnSync)(command, {
            cwd: workspace,
            shell: true,
            encoding: 'utf8',
            windowsHide: true,
        });
        log += `$ ${command}\n${ran.stdout ?? ''}${ran.stderr ?? ''}\n`;
        if (ran.status !== 0) {
            return { ok: false, log };
        }
    }
    return { ok: true, log };
}
async function startConfirmedThreads(plan, cap, runThread) {
    const limit = Math.max(1, Math.floor(cap) || 1);
    const next = {
        ...plan,
        confirmed: true,
        threads: plan.threads.map(thread => ({ ...thread })),
    };
    for (const thread of next.threads) {
        if (!thread.folder) {
            thread.folder = createThreadWorktree(next.workspace, `${next.id}-${thread.id}`);
        }
        thread.status = 'confirmed';
    }
    writeProjectPlan(next);
    let index = 0;
    const workers = Array.from({ length: Math.min(limit, next.threads.length) }, async () => {
        while (index < next.threads.length) {
            const current = index;
            index += 1;
            const thread = next.threads[current];
            thread.status = 'running';
            writeProjectPlan(next);
            try {
                const result = await runThread(thread, next);
                thread.report = result.report;
                thread.status = result.ok ? 'completed' : 'failed';
            }
            catch (err) {
                thread.report = err instanceof Error ? err.message : String(err);
                thread.status = 'failed';
            }
            writeProjectPlan(next);
        }
    });
    await Promise.all(workers);
    return next;
}
function finishConfirmedPlan(plan) {
    const ready = plan.threads.filter(thread => thread.folder && thread.status === 'completed');
    const merge = mergeThreadDiffs(plan.workspace, ready.map(thread => ({ id: thread.id, folder: thread.folder })));
    for (const thread of plan.threads) {
        if (merge.conflicts.some(conflict => conflict.threads.includes(thread.id))) {
            thread.status = 'conflict';
        }
    }
    const oracle = runWorkspaceOracle(plan.workspace);
    writeProjectPlan(plan);
    return { plan, merged: merge.merged, conflicts: merge.conflicts, oracle };
}
function listThreadChanges(threadFolder, workspace) {
    const out = [];
    const seen = new Set();
    const walkThread = (dir) => {
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '.CodeForge')
                continue;
            const abs = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walkThread(abs);
                continue;
            }
            const rel = path.relative(threadFolder, abs).replace(/\\/g, '/');
            seen.add(rel);
            const source = path.join(workspace, rel);
            const next = fs.readFileSync(abs, 'utf8');
            const prev = fs.existsSync(source) ? fs.readFileSync(source, 'utf8') : undefined;
            if (prev !== next)
                out.push({ rel, kind: 'write', body: next });
        }
    };
    const walkWorkspace = (dir) => {
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '.CodeForge')
                continue;
            const abs = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walkWorkspace(abs);
                continue;
            }
            const rel = path.relative(workspace, abs).replace(/\\/g, '/');
            if (!seen.has(rel) && !fs.existsSync(path.join(threadFolder, rel))) {
                out.push({ rel, kind: 'delete' });
            }
        }
    };
    walkThread(threadFolder);
    walkWorkspace(workspace);
    return out;
}
//# sourceMappingURL=coordinator.js.map