"use strict";
/**
 * CodeForge AI ↔ VS Code Bridge
 *
 * Connects the embedded AI platform tools to real VS Code APIs
 * (workspace FS, editor, terminal, diagnostics).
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
exports.VSCodeAIBridge = void 0;
exports.summarizeShellOutput = summarizeShellOutput;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const agentPrefs_1 = require("../settings/agentPrefs");
const sessionContext_1 = require("../storage/sessionContext");
const runtime_1 = require("../sandbox/runtime");
const consoleDecode_1 = require("../sandbox/consoleDecode");
const processKill_1 = require("../sandbox/processKill");
const shellPrep_1 = require("./shellPrep");
const workspaceWriteGate_1 = require("./workspaceWriteGate");
const agentJail_1 = require("./agentJail");
const clip_1 = require("../agent/clip");
const editTool_1 = require("../agent/editTool");
const applyPatch_1 = require("../agent/applyPatch");
const readMemory_1 = require("../agent/readMemory");
const editJournal_1 = require("../agent/editJournal");
const pathLease_1 = require("../agent/pathLease");
const harnessPaths_1 = require("../agent/harnessPaths");
const acceptanceGate_1 = require("../agent/acceptanceGate");
const terminalSnapshots_1 = require("../agent/terminalSnapshots");
/** Empty allowlist refuses every command. The client's list is the only permission. */
function managedServicesCommandRefusal(command) {
    if ((0, sessionContext_1.hostPolicy)() !== 'managed-services') {
        return undefined;
    }
    let allowed = [];
    try {
        const parsed = JSON.parse(process.env.CODEFORGE_COMMAND_ALLOWLIST || '[]');
        if (Array.isArray(parsed)) {
            allowed = parsed.map(item => String(item).toLowerCase());
        }
    }
    catch {
        allowed = [];
    }
    const first = command.trim().split(/\s+/)[0] ?? '';
    const name = first.replace(/^.*[\\/]/, '').toLowerCase();
    if (!name || !allowed.includes(name)) {
        return `Command '${name || command}' is not on this client's allowlist.`;
    }
    return undefined;
}
/**
 * Executes agent tools against the live VS Code workspace
 */
class VSCodeAIBridge {
    /** Set on a run or sub-run view (withJournal): its edits are recorded here instead of the shared journal. */
    journalOverride;
    /** Set on a run view: each written path is leased to this owner (see pathLease). */
    leaseOwner;
    journal() {
        const base = this.journalOverride ?? (0, editJournal_1.getEditJournal)();
        return this.leaseOwner ? (0, pathLease_1.leasedRecorder)(base, this.leaseOwner) : base;
    }
    /**
     * A view of this bridge that records its edits in `journal`. Used for one sub-run so that
     * parallel sub-runs do not share the turn's journal. Shares every other field with this bridge.
     */
    withJournal(journal, leaseOwner) {
        const view = Object.create(this);
        view.journalOverride = journal;
        view.leaseOwner = leaseOwner ?? this.leaseOwner;
        // Shell children are per run. A shared list would let Stop on one tab kill the other.
        view.backgroundChildren = [];
        view.activeShellChild = undefined;
        return view;
    }
    output;
    constructor(output) {
        this.output = output;
    }
    getWorkspaceRoot() {
        return (vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? this.fallbackWorkspaceRoot);
    }
    /** Agent file tools and shell. A tenant jail replaces the open product folder. */
    getAgentRoot() {
        return (0, agentJail_1.getAgentRootOverride)() ?? this.getWorkspaceRoot();
    }
    isAgentJailed() {
        return Boolean((0, agentJail_1.getAgentRootOverride)());
    }
    /** Used when the Extension Development Host opens with no folder. */
    setFallbackWorkspaceRoot(root) {
        this.fallbackWorkspaceRoot = root?.trim() || undefined;
    }
    fallbackWorkspaceRoot;
    /** Open/create the Agent Terminal so the user sees shell streaming before the first command. */
    async prepareAgentTerminal() {
        const cwd = this.getAgentRoot() ?? process.cwd();
        const mirror = this.ensureAgentTerminal(cwd);
        await mirror.ready;
        mirror.write('\x1b[90m[agent session ready — command output will stream here]\x1b[0m\r\n');
    }
    async execute(toolCall) {
        const start = Date.now();
        this.output.appendLine(`[bridge] ${toolCall.name} ${JSON.stringify(toolCall.arguments)}`);
        try {
            const output = await this.dispatch(toolCall);
            return {
                toolCallId: toolCall.id,
                success: true,
                output,
            };
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.output.appendLine(`[bridge] error (${Date.now() - start}ms): ${message}`);
            return {
                toolCallId: toolCall.id,
                success: false,
                output: '',
                error: message,
            };
        }
    }
    async dispatch(toolCall) {
        const args = toolCall.arguments;
        switch (toolCall.name) {
            case 'read': {
                const range = (0, readMemory_1.normalizeReadRange)(args);
                const window = range.droppedWindow
                    ? undefined
                    : { startLine: range.startLine, limit: range.limit };
                return this.readFile(String(args.path), {
                    ...window,
                    wholeWhenFits: toolCall.readWholeWhenFits === true,
                });
            }
            case 'write':
                return this.writeFile(String(args.path), String(args.content ?? ''));
            case 'edit':
                return this.editFile(String(args.path), String(args.old_string ?? ''), String(args.new_string ?? ''), args.replace_all === true || args.replace_all === 'true', toolCall.similarEdit);
            case 'apply_patch':
                return this.applyPatchFile(String(args.patch ?? args.patchText ?? ''), args.path ? String(args.path) : undefined);
            case 'list':
                return this.listDirectory(String(args.path ?? '.'), Boolean(args.recursive));
            case 'search':
                return this.search(String(args.pattern), args.path ? String(args.path) : undefined);
            case 'delete':
                return this.deleteFile(String(args.path));
            case 'rename':
                return this.renameFile(String(args.oldPath), String(args.newPath));
            case 'open':
                return this.openFile(String(args.path));
            case 'diagnostics':
                return this.getDiagnostics(args.path ? String(args.path) : undefined);
            case 'shell':
                return this.runInTerminal(String(args.command), toolCall.abortSignal);
            default:
                throw new Error(`Unknown bridge tool: ${toolCall.name}`);
        }
    }
    resolveUri(filePath, jail = true) {
        const root = jail ? this.getAgentRoot() : this.getWorkspaceRoot();
        const abs = path.isAbsolute(filePath)
            ? path.resolve(filePath)
            : root
                ? path.resolve(root, filePath)
                : undefined;
        if (!abs) {
            throw new Error('No workspace folder open');
        }
        if (jail && this.isAgentJailed()) {
            (0, agentJail_1.assertInsideAgentJail)(this.getAgentRoot(), abs);
        }
        return vscode.Uri.file(abs);
    }
    resolveReadableUri(filePath) {
        const root = this.getAgentRoot();
        const abs = path.isAbsolute(filePath)
            ? path.resolve(filePath)
            : root
                ? path.resolve(root, filePath)
                : undefined;
        if (!abs) {
            throw new Error('No workspace folder open');
        }
        if (this.isAgentJailed()) {
            (0, agentJail_1.assertReadableAgentPath)(this.getAgentRoot(), abs);
        }
        return vscode.Uri.file(abs);
    }
    async assertAgentWrite(tool, paths) {
        if (this.isAgentJailed()) {
            for (const p of paths)
                (0, agentJail_1.assertInsideAgentJail)(this.getAgentRoot(), p);
            return;
        }
        await (0, workspaceWriteGate_1.assertWorkspaceWriteAllowed)(tool, paths, this.getWorkspaceRoot());
    }
    async readFile(filePath, opts) {
        if ((0, acceptanceGate_1.isEnvSecretPath)(filePath)) {
            return (0, acceptanceGate_1.envReadRefusal)(filePath);
        }
        const uri = this.resolveReadableUri(filePath);
        try {
            try {
                const st = await vscode.workspace.fs.stat(uri);
                if (st.type === vscode.FileType.Directory) {
                    const listing = await this.listDirectory(filePath, false);
                    return [
                        `DIRECTORY ${filePath} — use list for folders; read is for files.`,
                        listing,
                    ].join('\n');
                }
            }
            catch {
                /* fall through to read / FILE_NOT_FOUND */
            }
            const bytes = await vscode.workspace.fs.readFile(uri);
            const text = Buffer.from(bytes).toString('utf8');
            return (0, readMemory_1.formatFileRead)({
                path: filePath,
                text,
                startLine: opts?.startLine,
                limit: opts?.limit,
                wholeWhenFits: opts?.wholeWhenFits,
            });
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            if (/ENOENT|FileNotFound|no such file/i.test(message)) {
                // Bare filenames often mean docs/<name> in card-driven workspaces.
                const bare = !/[\\/]/.test(filePath) && !filePath.toLowerCase().startsWith('docs/');
                if (bare) {
                    try {
                        const docsPath = `docs/${filePath}`;
                        const docsUri = this.resolveUri(docsPath);
                        await vscode.workspace.fs.stat(docsUri);
                        const redirected = await this.readFile(docsPath, opts);
                        return [
                            `("${filePath}" is not at the workspace root — showing docs/${filePath})`,
                            redirected,
                        ].join('\n');
                    }
                    catch {
                        /* fall through */
                    }
                }
                const suggestions = await this.suggestSimilarPaths(filePath);
                return [
                    `FILE_NOT_FOUND: ${filePath}`,
                    'This path does not exist yet. Create it with write if the task needs it; list/retrieve show existing names.',
                    suggestions.length
                        ? `Did you mean one of these?\n${suggestions.map(s => `- ${s}`).join('\n')}`
                        : '',
                ]
                    .filter(Boolean)
                    .join('\n');
            }
            throw err;
        }
    }
    /** Up to 3 sibling files with similar basenames (for FILE_NOT_FOUND hints). */
    async suggestSimilarPaths(filePath) {
        try {
            const norm = filePath.replace(/\\/g, '/');
            const slash = norm.lastIndexOf('/');
            const dir = slash >= 0 ? norm.slice(0, slash) : '.';
            const base = (slash >= 0 ? norm.slice(slash + 1) : norm).toLowerCase();
            if (!base)
                return [];
            const uri = this.resolveUri(dir === '.' ? '' : dir);
            const entries = await vscode.workspace.fs.readDirectory(uri);
            const scored = entries
                .filter(([, t]) => t === vscode.FileType.File)
                .map(([name]) => {
                const lower = name.toLowerCase();
                let score = 0;
                if (lower === base)
                    score = 100;
                else if (lower.includes(base) || base.includes(lower))
                    score = 50;
                else {
                    const a = new Set(lower);
                    const b = new Set(base);
                    let inter = 0;
                    for (const ch of a)
                        if (b.has(ch))
                            inter++;
                    score = inter;
                }
                return { name, score };
            })
                .filter(x => x.score > 0)
                .sort((a, b) => b.score - a.score)
                .slice(0, 3);
            return scored.map(x => (dir === '.' ? x.name : `${dir}/${x.name}`));
        }
        catch {
            return [];
        }
    }
    async writeFile(filePath, content) {
        await this.assertAgentWrite('write', [filePath]);
        try {
            await this.journal().recordBeforeWrite(filePath, p => this.readRaw(p));
        }
        catch {
            /* journal is best-effort */
        }
        const uri = this.resolveUri(filePath);
        const dir = vscode.Uri.joinPath(uri, '..');
        try {
            await vscode.workspace.fs.createDirectory(dir);
        }
        catch {
            // parent may already exist
        }
        const beforeFp = this.diagnosticsFingerprint(uri);
        await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf8'));
        this.journal().rememberWritten(filePath, content);
        try {
            const doc = await vscode.workspace.openTextDocument(uri);
            await vscode.window.showTextDocument(doc, { preview: false, preserveFocus: true });
        }
        catch {
            // open is best-effort
        }
        const base = `Wrote ${filePath} (${content.length} chars)`;
        return `${base}\n${await this.pollDiagnosticsAfterEdit(uri, filePath, beforeFp)}`;
    }
    /** Current text of a workspace file, or undefined when it does not exist. */
    async readRaw(filePath) {
        try {
            const bytes = await vscode.workspace.fs.readFile(this.resolveUri(filePath));
            return Buffer.from(bytes).toString('utf8');
        }
        catch {
            return undefined;
        }
    }
    async editFile(filePath, oldString, newString, replaceAll, similarEdit) {
        await this.assertAgentWrite('edit', [filePath]);
        try {
            await this.journal().recordBeforeWrite(filePath, p => this.readRaw(p));
        }
        catch {
            /* journal is best-effort */
        }
        const current = await this.readRaw(filePath);
        if (current === undefined) {
            throw new Error(`FILE_NOT_FOUND: ${filePath} — use write to create a new file.`);
        }
        const result = (0, editTool_1.applyEdit)(current, oldString, newString, replaceAll, {
            similar: similarEdit !== false,
        });
        if (!result.ok) {
            throw new Error(`edit ${filePath}: ${result.error}`);
        }
        if (result.alreadyApplied) {
            const excerpt = (0, clip_1.clipData)((0, editTool_1.excerptAround)(result.text, result.firstLine, newString), 4000);
            return [
                `Already applied: new_string is already present in ${filePath}. No write needed.`,
                'Do not retry this edit. Continue with any remaining fixes on other files.',
                excerpt,
            ].join('\n');
        }
        const uri = this.resolveUri(filePath);
        const beforeFp = this.diagnosticsFingerprint(uri);
        await vscode.workspace.fs.writeFile(uri, Buffer.from(result.text, 'utf8'));
        this.journal().rememberWritten(filePath, result.text);
        const excerpt = (0, clip_1.clipData)((0, editTool_1.excerptAround)(result.text, result.firstLine, newString), 4000);
        const total = result.text.split(/\r?\n/).length;
        const similarNote = (0, editTool_1.similarEditNote)(result);
        const base = `Edited ${filePath} (${result.count} replacement${result.count > 1 ? 's' : ''}; file now ${total} lines)${similarNote}\n${excerpt}`;
        return `${base}\n${await this.pollDiagnosticsAfterEdit(uri, filePath, beforeFp)}`;
    }
    async applyPatchFile(patchText, fallbackPath) {
        let text = String(patchText || '');
        if (fallbackPath && !/\*\*\*\s*(Add|Update|Delete)\s+File:/i.test(text)) {
            text = `*** Begin Patch\n*** Update File: ${fallbackPath}\n${text}\n*** End Patch`;
        }
        const parsed = (0, applyPatch_1.parsePatch)(text);
        if (!parsed.ok) {
            throw new Error(`apply_patch: ${parsed.error}`);
        }
        const patchPaths = parsed.hunks.flatMap(h => h.type === 'update' ? [h.path, h.movePath].filter(Boolean) : [h.path]);
        await this.assertAgentWrite('apply_patch', patchPaths);
        const applied = [];
        const diagPaths = [];
        for (const hunk of parsed.hunks) {
            const pathForHunk = hunk.type === 'update' ? hunk.movePath || hunk.path : hunk.path;
            try {
                await this.journal().recordBeforeWrite(pathForHunk, p => this.readRaw(p));
            }
            catch {
                /* best-effort */
            }
            if (hunk.type === 'add') {
                const uri = this.resolveUri(hunk.path);
                const beforeFp = this.diagnosticsFingerprint(uri);
                await vscode.workspace.fs.writeFile(uri, Buffer.from(hunk.contents, 'utf8'));
                this.journal().rememberWritten(hunk.path, hunk.contents);
                applied.push(`A ${hunk.path}`);
                diagPaths.push(await this.pollDiagnosticsAfterEdit(uri, hunk.path, beforeFp));
                continue;
            }
            if (hunk.type === 'delete') {
                const existing = await this.readRaw(hunk.path);
                if (existing === undefined) {
                    throw new Error(`apply_patch: Failed to delete ${hunk.path}: file does not exist`);
                }
                await vscode.workspace.fs.delete(this.resolveUri(hunk.path));
                applied.push(`D ${hunk.path}`);
                continue;
            }
            const existing = await this.readRaw(hunk.path);
            const updated = (0, applyPatch_1.applyPatchHunk)(hunk, () => existing);
            if (!updated.ok) {
                throw new Error(`apply_patch: ${updated.error}`);
            }
            const dest = hunk.movePath || hunk.path;
            const uri = this.resolveUri(dest);
            const beforeFp = this.diagnosticsFingerprint(uri);
            await vscode.workspace.fs.writeFile(uri, Buffer.from(updated.text, 'utf8'));
            this.journal().rememberWritten(dest, updated.text);
            if (hunk.movePath && hunk.movePath !== hunk.path) {
                await vscode.workspace.fs.delete(this.resolveUri(hunk.path));
            }
            applied.push(`M ${dest}`);
            diagPaths.push(await this.pollDiagnosticsAfterEdit(uri, dest, beforeFp));
        }
        const diagBlock = diagPaths.length ? `\n${diagPaths.join('\n')}` : '';
        return `Success. Updated the following files:\n${applied.join('\n')}${diagBlock}`;
    }
    async listDirectory(dirPath, recursive) {
        const normalized = (dirPath || '.').replace(/\\/g, '/');
        const uri = this.resolveUri(normalized === '' ? '.' : normalized);
        let entries;
        try {
            entries = await vscode.workspace.fs.readDirectory(uri);
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new Error(`Cannot list "${normalized}": ${message}`);
        }
        // Cursor-like: never dump the whole tree. Cap entries; shallow recurse only.
        const MAX_LINES = 80;
        const lines = [];
        let truncated = false;
        const walk = async (rel, depth) => {
            const target = this.resolveUri(rel === '' ? '.' : rel);
            let kids;
            try {
                kids = await vscode.workspace.fs.readDirectory(target);
            }
            catch {
                return;
            }
            for (const [name, type] of kids) {
                if (lines.length >= MAX_LINES) {
                    truncated = true;
                    return;
                }
                const isDir = type === vscode.FileType.Directory;
                const childRel = rel === '.' || rel === '' ? name : `${rel.replace(/\\/g, '/')}/${name}`;
                lines.push(isDir ? `${childRel}/` : childRel);
                if (recursive && isDir && depth < 1) {
                    await walk(childRel, depth + 1);
                }
            }
        };
        // Non-recursive: only immediate children (legacy format with name/ for dirs)
        if (!recursive) {
            for (const [name, type] of entries) {
                if (lines.length >= MAX_LINES) {
                    truncated = true;
                    break;
                }
                const isDir = type === vscode.FileType.Directory;
                lines.push(isDir ? `${name}/` : name);
            }
        }
        else {
            await walk(normalized === '' ? '.' : normalized, 0);
        }
        if (!lines.length) {
            return '(empty directory)';
        }
        if (truncated || recursive) {
            lines.push(recursive
                ? `…[capped ≤${MAX_LINES} entries, max depth 1 — list a specific subfolder or use retrieve]`
                : `…[capped ≤${MAX_LINES} entries]`);
        }
        return lines.join('\n');
    }
    async search(pattern, searchPath) {
        const matches = [];
        const root = this.getAgentRoot();
        const fs = await Promise.resolve().then(() => __importStar(require('fs/promises')));
        const pathMod = await Promise.resolve().then(() => __importStar(require('path')));
        // If searchPath is a single file, grep it in-process (no ripgrep).
        if (searchPath && root) {
            const abs = path.isAbsolute(searchPath)
                ? searchPath
                : pathMod.join(root, searchPath);
            if (this.isAgentJailed())
                (0, agentJail_1.assertInsideAgentJail)(root, abs);
            try {
                const st = await fs.stat(abs);
                if (st.isFile()) {
                    const text = await fs.readFile(abs, 'utf8');
                    let regex;
                    try {
                        regex = new RegExp(pattern, 'i');
                    }
                    catch {
                        regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
                    }
                    const lines = text.split(/\r?\n/);
                    for (let i = 0; i < lines.length && matches.length < 60; i++) {
                        if (regex.test(lines[i])) {
                            matches.push(`${abs}:${i + 1}: ${lines[i].trim().slice(0, 200)}`);
                        }
                    }
                    return matches.length
                        ? matches.join('\n')
                        : `No matches for ${pattern} in ${searchPath}`;
                }
            }
            catch {
                /* not a readable file — fall through */
            }
        }
        if (this.isAgentJailed() && root) {
            const start = searchPath
                ? pathMod.resolve(pathMod.isAbsolute(searchPath) ? searchPath : pathMod.join(root, searchPath))
                : root;
            (0, agentJail_1.assertInsideAgentJail)(root, start);
            let regex;
            try {
                regex = new RegExp(pattern, 'i');
            }
            catch {
                regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            }
            const walk = async (dir) => {
                if (matches.length >= 60)
                    return;
                let entries;
                try {
                    entries = await fs.readdir(dir, { withFileTypes: true });
                }
                catch {
                    return;
                }
                for (const entry of entries) {
                    if (matches.length >= 60)
                        return;
                    if (entry.name === 'node_modules' || entry.name === '.git')
                        continue;
                    const full = pathMod.join(dir, entry.name);
                    if (entry.isDirectory()) {
                        await walk(full);
                        continue;
                    }
                    if (!entry.isFile())
                        continue;
                    try {
                        const text = await fs.readFile(full, 'utf8');
                        if (text.includes('\u0000'))
                            continue;
                        const lines = text.split(/\r?\n/);
                        for (let i = 0; i < lines.length && matches.length < 60; i++) {
                            if (regex.test(lines[i])) {
                                matches.push(`${full}:${i + 1}: ${lines[i].trim().slice(0, 200)}`);
                            }
                        }
                    }
                    catch {
                        /* skip unreadable */
                    }
                }
            };
            await walk(start);
            return matches.length ? matches.join('\n') : `No matches for ${pattern}`;
        }
        const include = searchPath
            ? new vscode.RelativePattern(this.resolveReadableUri(searchPath), '**/*')
            : '**/*';
        const exclude = harnessPaths_1.WORKSPACE_SEARCH_EXCLUDE;
        const ws = vscode.workspace;
        try {
            if (typeof ws.findTextInFiles === 'function') {
                await ws.findTextInFiles({ pattern, isCaseSensitive: false, isRegExp: true }, {
                    maxResults: 60,
                    previewOptions: { matchLines: 1, charsPerLine: 200 },
                    include,
                    exclude,
                }, result => {
                    if ((0, harnessPaths_1.isHarnessPrivatePath)(result.uri.fsPath))
                        return;
                    const line = (result.ranges?.[0]?.[0]?.start.line ?? 0) + 1;
                    const preview = result.preview?.text?.trim() ?? '';
                    matches.push(`${result.uri.fsPath}:${line}: ${preview}`);
                });
                if (matches.length) {
                    return matches.join('\n');
                }
            }
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (!/ENOENT|ripgrep|spawn/i.test(msg)) {
                // unexpected — still try node scan
            }
        }
        // Node fallback (no ripgrep): limited workspace scan.
        try {
            const results = await vscode.workspace.findFiles(include, exclude, 400);
            let regex;
            try {
                regex = new RegExp(pattern, 'i');
            }
            catch {
                regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            }
            for (const uri of results) {
                if (matches.length >= 60)
                    break;
                if ((0, harnessPaths_1.isHarnessPrivatePath)(uri.fsPath))
                    continue;
                try {
                    const bytes = await vscode.workspace.fs.readFile(uri);
                    const text = Buffer.from(bytes).toString('utf8');
                    if (text.includes('\u0000'))
                        continue;
                    const lines = text.split(/\r?\n/);
                    for (let i = 0; i < lines.length && matches.length < 60; i++) {
                        if (regex.test(lines[i])) {
                            matches.push(`${uri.fsPath}:${i + 1}: ${lines[i].trim().slice(0, 200)}`);
                        }
                    }
                }
                catch {
                    /* skip unreadable */
                }
            }
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            return `Error: search failed (${msg}). Prefer retrieve or read a known path.`;
        }
        return matches.length ? matches.join('\n') : `No matches for ${pattern}`;
    }
    async deleteFile(filePath) {
        await this.assertAgentWrite('delete', [filePath]);
        try {
            await this.journal().recordBeforeWrite(filePath, p => this.readRaw(p), { deleting: true });
        }
        catch {
            /* journal is best-effort */
        }
        const uri = this.resolveUri(filePath);
        await vscode.workspace.fs.delete(uri, { useTrash: true });
        return `Deleted ${filePath}`;
    }
    async renameFile(oldPath, newPath) {
        await this.assertAgentWrite('rename', [oldPath, newPath]);
        try {
            await this.journal().recordBeforeWrite(oldPath, p => this.readRaw(p), { deleting: true });
            await this.journal().recordBeforeWrite(newPath, p => this.readRaw(p));
        }
        catch {
            /* journal is best-effort */
        }
        const from = this.resolveUri(oldPath);
        const to = this.resolveUri(newPath);
        await vscode.workspace.fs.rename(from, to, { overwrite: false });
        return `Renamed ${oldPath} -> ${newPath}`;
    }
    /** Write raw bytes without journaling (used by Undo / Restore). */
    async writeRaw(filePath, content) {
        const uri = this.resolveUri(filePath);
        const dir = vscode.Uri.joinPath(uri, '..');
        try {
            await vscode.workspace.fs.createDirectory(dir);
        }
        catch {
            /* parent may exist */
        }
        await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf8'));
    }
    /** Delete without journaling (used by Undo / Restore). */
    async deleteRaw(filePath) {
        await vscode.workspace.fs.delete(this.resolveUri(filePath), { useTrash: false });
    }
    async openFile(filePath) {
        const uri = this.resolveUri(filePath);
        const doc = await vscode.workspace.openTextDocument(uri);
        await vscode.window.showTextDocument(doc);
        return `Opened ${filePath}`;
    }
    getDiagnostics(filePath) {
        const all = vscode.languages.getDiagnostics();
        const lines = [];
        for (const [uri, diags] of all) {
            if (filePath && !uri.fsPath.replace(/\\/g, '/').endsWith(filePath.replace(/\\/g, '/'))) {
                continue;
            }
            for (const d of diags.slice(0, 20)) {
                lines.push(`${uri.fsPath}:${d.range.start.line + 1} [${vscode.DiagnosticSeverity[d.severity]}] ${d.message}`);
            }
        }
        return lines.length ? lines.join('\n') : 'No diagnostics';
    }
    diagnosticsFingerprint(uri) {
        const diags = vscode.languages.getDiagnostics(uri) ?? [];
        return diags
            .map(d => `${d.range.start.line}:${d.severity}:${d.message}`)
            .sort()
            .join('|');
    }
    formatDiagnosticsBlock(uri, displayPath) {
        const diags = (vscode.languages.getDiagnostics(uri) ?? [])
            .filter(d => d.severity === vscode.DiagnosticSeverity.Error)
            .slice(0, 10);
        if (!diags.length) {
            return `No errors reported by the language server within 1.5s.`;
        }
        const lines = diags.map(d => `${d.range.start.line + 1}: ${d.message}`);
        return `Diagnostics for ${displayPath} (errors, max 10):\n${lines.join('\n')}`;
    }
    /**
     * After a successful mutate, poll LSP diagnostics every 150ms up to 1.5s
     * until the set differs from the pre-edit fingerprint (or the deadline).
     */
    async pollDiagnosticsAfterEdit(uri, displayPath, beforeFingerprint) {
        const deadline = Date.now() + 1500;
        let last = this.diagnosticsFingerprint(uri);
        while (Date.now() < deadline) {
            if (last !== beforeFingerprint)
                break;
            await new Promise(r => setTimeout(r, 150));
            last = this.diagnosticsFingerprint(uri);
        }
        return this.formatDiagnosticsBlock(uri, displayPath);
    }
    agentPty;
    /** Background servers (dotnet run, etc.) kept alive so the PTY keeps streaming. */
    backgroundChildren = [];
    activeShellChild;
    ensureAgentTerminal(cwd) {
        if (this.agentPty) {
            try {
                this.agentPty.terminal.show(true);
            }
            catch {
                this.agentPty = undefined;
            }
            if (this.agentPty) {
                return this.agentPty;
            }
        }
        const writeEmitter = new vscode.EventEmitter();
        const pending = [];
        let opened = false;
        const fire = (text) => {
            // PTY expects \r\n line endings
            const normalized = text.replace(/\r?\n/g, '\r\n');
            if (!opened) {
                pending.push(normalized);
                return;
            }
            writeEmitter.fire(normalized);
        };
        let resolveReady;
        const ready = new Promise(resolve => {
            resolveReady = resolve;
        });
        const pty = {
            onDidWrite: writeEmitter.event,
            open: () => {
                opened = true;
                writeEmitter.fire('\x1b[1mCodeForge Agent Terminal\x1b[0m\r\n');
                writeEmitter.fire(`cwd: ${cwd}\r\n`);
                writeEmitter.fire('(shell output streams here while the agent runs commands)\r\n\r\n');
                for (const chunk of pending) {
                    writeEmitter.fire(chunk);
                }
                pending.length = 0;
                resolveReady();
            },
            close: () => {
                this.agentPty = undefined;
                for (const child of this.backgroundChildren) {
                    (0, processKill_1.killProcessTree)(child);
                }
                this.backgroundChildren = [];
            },
            handleInput: () => {
                // read-only mirror — ignore keystrokes
            },
        };
        const terminal = vscode.window.createTerminal({
            name: 'CodeForge Agent',
            pty,
        });
        terminal.show(true);
        void vscode.commands.executeCommand('workbench.action.terminal.focus');
        this.agentPty = {
            terminal,
            ready,
            write: fire,
        };
        // If open() is delayed, unblock after a short wait so spawn is not stuck forever.
        setTimeout(() => resolveReady(), 1500);
        return this.agentPty;
    }
    /** Kill foreground + background agent shell processes (Stop). */
    abortRunningShells() {
        for (const child of this.backgroundChildren) {
            (0, processKill_1.killProcessTree)(child);
        }
        this.backgroundChildren = [];
        if (this.activeShellChild) {
            (0, processKill_1.killProcessTree)(this.activeShellChild);
            this.activeShellChild = undefined;
        }
        try {
            this.agentPty?.write('\r\n\x1b[33m[aborted by user]\x1b[0m\r\n');
        }
        catch {
            /* ignore */
        }
    }
    async runInTerminal(command, abortSignal) {
        const cwd = this.getAgentRoot();
        if (!cwd) {
            throw new Error('No workspace folder open — use File → Open Folder (or the CodeForge welcome action), then retry. Shell, list, and write need a workspace root.');
        }
        const jailRefusal = (0, agentJail_1.shellJailRefusal)(command, this.isAgentJailed() ? cwd : undefined);
        if (jailRefusal) {
            this.output.appendLine(`[shell] ${jailRefusal}`);
            return jailRefusal;
        }
        const allowRefusal = managedServicesCommandRefusal(command);
        if (allowRefusal) {
            this.output.appendLine(`[shell] ${allowRefusal}`);
            return allowRefusal;
        }
        if (abortSignal?.aborted) {
            return 'exit 130\n(aborted before start)';
        }
        const prepared = (0, shellPrep_1.prepareWindowsCommand)(command, cwd);
        if ('notRun' in prepared && prepared.notRun) {
            this.output.appendLine(`[shell] ${prepared.message}`);
            return prepared.message;
        }
        const workerRun = process.env.CODEFORGE_WORKER === '1';
        const level = (0, runtime_1.resolveSandboxLevel)(prepared.command, {
            configured: workerRun ? 'isolated' : (0, agentPrefs_1.readAiPref)('shellSandbox', 'restricted'),
            fullFreedom: workerRun || (0, sessionContext_1.hostPolicy)() === 'managed-services'
                ? false
                : (0, agentPrefs_1.readAiPref)('fullAgentFreedom', false) === true,
        });
        this.output.appendLine(`[shell:${level}] $ ${prepared.display}`);
        if (prepared.note) {
            this.output.appendLine(`[shell] ${prepared.note}`);
        }
        const longRunning = isLongRunningCommand(prepared.command);
        const mirror = this.ensureAgentTerminal(prepared.cwd);
        await mirror.ready;
        mirror.write(`\r\n\x1b[36m$ ${prepared.display}\x1b[0m\r\n`);
        mirror.write(`\x1b[90m[sandbox=${level}]\x1b[0m\r\n`);
        if (longRunning) {
            mirror.write('\x1b[33m[long-running — output streams here; agent continues after startup]\x1b[0m\r\n');
        }
        // Long-running servers keep the live spawn + terminal mirror path.
        // Other commands go through the sandbox runtime (env scrub / policy).
        // isolated always uses the file jail: the live spawn path is not a jail.
        if (!longRunning || level === 'isolated') {
            const result = await (0, runtime_1.runSandboxed)({
                cwd: prepared.cwd,
                command: prepared.command,
                level,
                timeoutMs: 120_000,
                abortSignal,
                onStdout: t => mirror.write(t),
                onStderr: t => mirror.write(t),
            });
            const exit = result.aborted ? 130 : result.timedOut ? 124 : result.exitCode;
            mirror.write(`\x1b[90m[exit ${exit} sandbox=${result.level}]\x1b[0m\r\n`);
            const raw = `${result.stdout}${result.stderr ? '\n' + result.stderr : ''}`;
            const body = summarizeShellOutput(raw, 8000, exit);
            let out = body
                ? `exit ${exit}\ncwd: ${prepared.cwd}\nsandbox: ${result.level}\n\n${body}`
                : `exit ${exit}\ncwd: ${prepared.cwd}\nsandbox: ${result.level}\n(no output)`;
            if (result.aborted)
                out += '\n\n[Aborted by user — Stop]';
            if (result.timedOut)
                out += '\n\n[Timeout]';
            this.output.appendLine(out.slice(0, 2500));
            (0, terminalSnapshots_1.writeTerminalSnapshot)({
                workspaceRoot: cwd,
                id: `fg-${Date.now().toString(36)}`,
                cwd: prepared.cwd,
                command: prepared.display,
                started: new Date().toISOString(),
                exitCode: exit,
                running: false,
                output: raw,
            });
            return out;
        }
        const { spawn } = await Promise.resolve().then(() => __importStar(require('child_process')));
        const { scrubEnv, cmdExeSpawn } = await Promise.resolve().then(() => __importStar(require('../sandbox/runtime')));
        const isWin = process.platform === 'win32';
        const shell = isWin ? 'cmd.exe' : '/bin/bash';
        const cmdSpawn = isWin ? cmdExeSpawn(prepared.command) : undefined;
        const args = cmdSpawn ? cmdSpawn.args : ['-lc', prepared.command];
        const childEnv = level === 'unrestricted' || level === 'safe-local'
            ? { ...process.env }
            : scrubEnv(process.env);
        return new Promise(resolve => {
            const chunks = [];
            let settled = false;
            const finish = (code, opts) => {
                if (settled)
                    return;
                settled = true;
                if (this.activeShellChild === child) {
                    this.activeShellChild = undefined;
                }
                abortSignal?.removeEventListener('abort', onAbort);
                const raw = chunks.join('');
                const exit = opts?.aborted ? 130 : code ?? 1;
                if (opts?.aborted) {
                    mirror.write('\x1b[33m[aborted by user]\x1b[0m\r\n');
                }
                else if (!opts?.background) {
                    mirror.write(`\x1b[90m[exit ${exit}]\x1b[0m\r\n`);
                }
                else {
                    mirror.write(`\x1b[33m[still running in this terminal — pid ${opts.pid ?? '?'}]\x1b[0m\r\n`);
                }
                const body = summarizeShellOutput(raw, 8000, exit);
                let result = body
                    ? `exit ${exit}\ncwd: ${prepared.cwd}\nsandbox: ${level}\n\n${body}`
                    : `exit ${exit}\ncwd: ${prepared.cwd}\nsandbox: ${level}\n(no output)`;
                if (opts?.aborted) {
                    result += '\n\n[Aborted by user — Stop]';
                }
                else if (opts?.background) {
                    result +=
                        `\n\n[Process still running in Agent Terminal (pid ${opts.pid ?? '?'}). ` +
                            `It keeps running; starting it again would conflict with this instance.]`;
                }
                this.output.appendLine(result.slice(0, 2500));
                resolve(result);
            };
            const child = spawn(shell, args, {
                cwd: prepared.cwd,
                env: childEnv,
                windowsHide: true,
                windowsVerbatimArguments: !!cmdSpawn,
            });
            this.activeShellChild = child;
            const onAbort = () => {
                (0, processKill_1.killProcessTree)(child);
                finish(130, { aborted: true });
            };
            if (abortSignal) {
                if (abortSignal.aborted) {
                    onAbort();
                    return;
                }
                abortSignal.addEventListener('abort', onAbort, { once: true });
            }
            const onChunk = (buf) => {
                const text = (0, consoleDecode_1.decodeConsoleBuffer)(buf);
                chunks.push(text);
                mirror.write(text);
                if (longRunning &&
                    !settled &&
                    /now listening|listening on|application started|started server|ready on/i.test(chunks.join(''))) {
                    this.backgroundChildren.push(child);
                    finish(0, { background: true, pid: child.pid });
                }
            };
            child.stdout?.on('data', onChunk);
            child.stderr?.on('data', onChunk);
            child.on('error', err => {
                mirror.write(`\x1b[31m${err.message}\x1b[0m\r\n`);
                chunks.push(err.message);
                finish(1);
            });
            child.on('close', code => {
                if (!settled) {
                    finish(code);
                }
                else {
                    mirror.write(`\x1b[90m[background exit ${code ?? 1}]\x1b[0m\r\n`);
                }
            });
            const handoffMs = 12_000;
            setTimeout(() => {
                if (settled)
                    return;
                this.backgroundChildren.push(child);
                finish(0, { background: true, pid: child.pid });
            }, handoffMs);
        });
    }
}
exports.VSCodeAIBridge = VSCodeAIBridge;
const LONG_RUNNING_RE = /\b(dotnet\s+run|dotnet\s+watch|npm\s+start|npm\s+run\s+dev|yarn\s+dev|pnpm\s+dev|cargo\s+run|flask\s+run|uvicorn\b|python\s+-m\s+http\.server)\b/i;
function isLongRunningCommand(command) {
    return LONG_RUNNING_RE.test(command);
}
/**
 * Clip shell stdout for the model. Build/test logs keep error signal lines;
 * a green exit keeps only the pass summary. JSON/CLI dumps keep a plain head clip.
 */
function summarizeShellOutput(raw, maxChars = 8000, exitCode) {
    const text = raw.replace(/\r\n/g, '\n').trim();
    if (!text)
        return '';
    return (0, clip_1.looksLikeBuildTestOutput)(text)
        ? (0, clip_1.clipBuildOutput)(text, maxChars, exitCode !== undefined ? { exitCode } : undefined)
        : (0, clip_1.clipData)(text, maxChars);
}
//# sourceMappingURL=vscodeBridge.js.map