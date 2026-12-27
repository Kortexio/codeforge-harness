"use strict";
/**
 * Git intelligence tools (status, diff, log, blame, conflicts, commit message).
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
exports.gitStatus = gitStatus;
exports.gitDiff = gitDiff;
exports.gitLog = gitLog;
exports.suggestCommitMessage = suggestCommitMessage;
exports.gitBlame = gitBlame;
exports.parseMergeConflicts = parseMergeConflicts;
exports.gitConflicts = gitConflicts;
exports.applyConflictResolution = applyConflictResolution;
exports.gitAdd = gitAdd;
exports.gitCommit = gitCommit;
exports.gitPush = gitPush;
exports.ghPrCreate = ghPrCreate;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const child_process_1 = require("child_process");
const util_1 = require("util");
const execFileAsync = (0, util_1.promisify)(child_process_1.execFile);
function root() {
    const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!folder) {
        throw new Error('No workspace folder open');
    }
    return folder;
}
async function git(args) {
    const { stdout, stderr } = await execFileAsync('git', args, {
        cwd: root(),
        maxBuffer: 2 * 1024 * 1024,
        windowsHide: true,
    });
    return (stdout || stderr || '').trim() || '(empty)';
}
async function gitStatus() {
    return git(['status', '--short', '--branch']);
}
async function gitDiff(pathFilter) {
    const args = ['diff', '--stat'];
    if (pathFilter) {
        args.push('--', pathFilter);
    }
    const stat = await git(args);
    const fullArgs = ['diff'];
    if (pathFilter) {
        fullArgs.push('--', pathFilter);
    }
    const full = await git(fullArgs);
    const clipped = full.length > 15000 ? full.slice(0, 15000) + '\n…[truncated]' : full;
    return `${stat}\n\n${clipped}`;
}
async function gitLog(count = 10) {
    return git(['log', `-${Math.min(50, Math.max(1, count))}`, '--oneline', '--decorate']);
}
async function suggestCommitMessage(diffHint) {
    const status = await gitStatus();
    const diff = diffHint ?? (await git(['diff', '--stat', 'HEAD']));
    const lines = status.split('\n').filter(Boolean);
    const files = lines
        .filter(l => !l.startsWith('##'))
        .map(l => l.replace(/^..\s+/, '').trim())
        .slice(0, 8);
    const scope = files[0]?.split(/[\\/]/)[0] ?? 'repo';
    const summary = files.length === 1
        ? `update ${files[0]}`
        : files.length > 1
            ? `update ${files.length} files in ${scope}`
            : 'update project';
    return [
        `Suggested commit message:`,
        ``,
        `chore(${scope}): ${summary}`,
        ``,
        `Based on:`,
        status,
        ``,
        diff.slice(0, 2000),
    ].join('\n');
}
async function gitBlame(filePath, startLine, endLine) {
    const args = ['blame', '--line-porcelain'];
    if (startLine !== undefined) {
        const end = endLine ?? startLine;
        args.push('-L', `${startLine},${end}`);
    }
    args.push('--', filePath);
    const out = await git(args);
    return out.length > 12_000 ? out.slice(0, 12_000) + '\n…[truncated]' : out;
}
function parseMergeConflicts(filePath, content) {
    const conflicts = [];
    const lines = content.split(/\r?\n/);
    let i = 0;
    while (i < lines.length) {
        if (lines[i].startsWith('<<<<<<<')) {
            const startLine = i + 1;
            let ours = '';
            let theirs = '';
            let base;
            let inOurs = true;
            let inBase = false;
            i++;
            while (i < lines.length && !lines[i].startsWith('>>>>>>>')) {
                if (lines[i].startsWith('|||||||')) {
                    inOurs = false;
                    inBase = true;
                }
                else if (lines[i].startsWith('=======')) {
                    inBase = false;
                    inOurs = false;
                }
                else if (inOurs) {
                    ours += lines[i] + '\n';
                }
                else if (inBase) {
                    base = (base ?? '') + lines[i] + '\n';
                }
                else {
                    theirs += lines[i] + '\n';
                }
                i++;
            }
            conflicts.push({
                filePath,
                startLine,
                endLine: i + 1,
                ours: ours.trimEnd(),
                theirs: theirs.trimEnd(),
                base: base?.trimEnd(),
            });
        }
        i++;
    }
    return conflicts;
}
async function gitConflicts(pathFilter) {
    const status = await git(['status', '--short']);
    const unmerged = status
        .split('\n')
        .filter(l => /^(UU|AA|DD|AU|UA|DU|UD)\s/.test(l))
        .map(l => l.replace(/^..\s+/, '').trim())
        .filter(Boolean);
    const targets = pathFilter
        ? unmerged.filter(p => p.replace(/\\/g, '/').includes(pathFilter.replace(/\\/g, '/')))
        : unmerged;
    // Also scan working tree for conflict markers if status empty
    let files = targets;
    if (!files.length) {
        try {
            const grep = await git(['grep', '-l', '^<<<<<<<', '--', pathFilter || '.']);
            files = grep === '(empty)' ? [] : grep.split('\n').filter(Boolean);
        }
        catch {
            files = [];
        }
    }
    if (!files.length) {
        return 'No merge conflicts detected.';
    }
    const parts = [`Conflict files (${files.length}):`];
    for (const file of files.slice(0, 12)) {
        try {
            const full = path.isAbsolute(file) ? file : path.join(root(), file);
            const content = await fs.readFile(full, 'utf8');
            const conflicts = parseMergeConflicts(file, content);
            parts.push(`\n## ${file} — ${conflicts.length} conflict(s)`);
            for (const c of conflicts.slice(0, 5)) {
                parts.push(`### lines ${c.startLine}-${c.endLine}`, 'ours:\n```\n' + c.ours.slice(0, 1500) + '\n```', 'theirs:\n```\n' + c.theirs.slice(0, 1500) + '\n```');
            }
        }
        catch (err) {
            parts.push(`\n## ${file}\n(error: ${err instanceof Error ? err.message : String(err)})`);
        }
    }
    return parts.join('\n');
}
async function applyConflictResolution(filePath, resolvedContent) {
    const full = path.isAbsolute(filePath) ? filePath : path.join(root(), filePath);
    await fs.writeFile(full, resolvedContent, 'utf8');
    await git(['add', '--', filePath]);
    return `Wrote resolution to ${filePath} and staged with git add`;
}
async function gitAdd(paths) {
    const args = ['add'];
    if (paths?.length)
        args.push('--', ...paths);
    else
        args.push('-A');
    await git(args);
    return `Staged: ${paths?.length ? paths.join(', ') : 'all changes'}\n\n${await gitStatus()}`;
}
async function gitCommit(message) {
    const msg = String(message ?? '').trim();
    if (!msg)
        return 'Error: commit message is required';
    // HEREDOC-style via multiple -m is safer on Windows than shell heredoc
    const parts = msg.split(/\n\n/).filter(Boolean);
    const args = ['commit'];
    for (const p of parts)
        args.push('-m', p);
    try {
        const out = await git(args);
        return `${out}\n\n${await gitStatus()}`;
    }
    catch (err) {
        return `Error: git commit failed: ${err instanceof Error ? err.message : String(err)}`;
    }
}
async function gitPush(opts) {
    const remote = opts?.remote || 'origin';
    const args = ['push'];
    if (opts?.setUpstream) {
        args.push('-u', remote, opts.branch || 'HEAD');
    }
    else if (opts?.branch) {
        args.push(remote, opts.branch);
    }
    try {
        return await git(args);
    }
    catch (err) {
        return `Error: git push failed: ${err instanceof Error ? err.message : String(err)}`;
    }
}
async function ghPrCreate(opts) {
    const title = String(opts.title ?? '').trim();
    if (!title)
        return 'Error: title is required';
    const body = String(opts.body ?? '').trim() || title;
    const args = [
        'pr',
        'create',
        '--title',
        title,
        '--body',
        body,
    ];
    if (opts.base)
        args.push('--base', opts.base);
    if (opts.draft)
        args.push('--draft');
    try {
        const { stdout, stderr } = await execFileAsync('gh', args, {
            cwd: root(),
            maxBuffer: 2 * 1024 * 1024,
            windowsHide: true,
        });
        return (stdout || stderr || '').trim() || 'PR created';
    }
    catch (err) {
        return `Error: gh pr create failed: ${err instanceof Error ? err.message : String(err)}`;
    }
}
//# sourceMappingURL=gitTools.js.map