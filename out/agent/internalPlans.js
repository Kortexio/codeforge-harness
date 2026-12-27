"use strict";
/**
 * Internal model-only plans under `{workspace}/.CodeForge/plans/`.
 * Not shown in the chat UI — harness injects the current item into context.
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
exports.CURRENT_POINTER = exports.PLANS_DIR_REL = void 0;
exports.looksLikeScaffoldTask = looksLikeScaffoldTask;
exports.hashTask = hashTask;
exports.plansDir = plansDir;
exports.parsePlanTodos = parsePlanTodos;
exports.readCurrentPlan = readCurrentPlan;
exports.writeInternalPlan = writeInternalPlan;
exports.archiveCurrentPlan = archiveCurrentPlan;
exports.resolveCurrentPlan = resolveCurrentPlan;
exports.parsePlanChecklist = parsePlanChecklist;
exports.upsertTaskPlan = upsertTaskPlan;
exports.createInternalPlan = createInternalPlan;
exports.ensureScaffoldPlan = ensureScaffoldPlan;
exports.formatPlanForPrompt = formatPlanForPrompt;
exports.currentPlanItem = currentPlanItem;
exports.planListsPath = planListsPath;
exports.pathAllowedByPlan = pathAllowedByPlan;
exports.advancePlanAfterWrites = advancePlanAfterWrites;
exports.parseScaffoldPlanJson = parseScaffoldPlanJson;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const crypto_1 = require("crypto");
const workRecords_1 = require("./workRecords");
const stateDb_1 = require("../storage/stateDb");
exports.PLANS_DIR_REL = '.CodeForge/plans';
exports.CURRENT_POINTER = 'current.json';
/** Heuristic: user asked for a full project / many files in one go. */
function looksLikeScaffoldTask(task) {
    const t = String(task || '');
    if (t.length < 80)
        return false;
    return (/\b(projeto completo|complete project|scaffold|gera(r)? um projeto|generate (a |the )?project|all files|todos os ficheiros|estrutura de pastas|folder structure)\b/i.test(t) ||
        (/\b(package\.json|tsconfig|vite\.config)\b/i.test(t) &&
            /\b(completo|complete|full|inteiro|from scratch|do zero)\b/i.test(t)));
}
function hashTask(task) {
    const normalized = String(task || '')
        .trim()
        .slice(0, 500)
        .toLowerCase()
        .replace(/\s+/g, ' ');
    return (0, crypto_1.createHash)('sha256').update(normalized).digest('hex').slice(0, 16);
}
function plansDir(workspaceRoot) {
    return path.join(workspaceRoot, '.CodeForge', 'plans');
}
async function ensurePlansDir(workspaceRoot) {
    const dir = plansDir(workspaceRoot);
    await fs.mkdir(dir, { recursive: true });
    await fs.mkdir(path.join(dir, 'archive'), { recursive: true });
    const gitignore = path.join(dir, '.gitignore');
    try {
        await fs.access(gitignore);
    }
    catch {
        await fs.writeFile(gitignore, '*\n!.gitignore\n', 'utf8');
    }
    return dir;
}
const PLAN_STATUSES = new Set(['pending', 'done', 'skipped']);
function unquoteYaml(value) {
    const text = value.trim();
    if (text.startsWith('"') && text.endsWith('"')) {
        try {
            return JSON.parse(text);
        }
        catch {
            return text.slice(1, -1);
        }
    }
    return text;
}
/** Read todo statuses from a `.plan.md` this repo wrote. */
function parsePlanTodos(text) {
    if (!text.startsWith('---\n'))
        return undefined;
    const todosAt = text.indexOf('\ntodos:\n');
    const end = text.indexOf('\n---\n', 4);
    if (todosAt < 0 || end < 0 || todosAt > end)
        return undefined;
    const todos = [];
    let current;
    const flush = () => {
        if (current?.id && current.content && current.status && PLAN_STATUSES.has(current.status)) {
            todos.push({ id: current.id, content: current.content, status: current.status });
        }
    };
    for (const line of text.slice(todosAt + '\ntodos:\n'.length, end).split(/\r?\n/)) {
        const id = /^ {2}- id: (.*)$/.exec(line);
        if (id) {
            flush();
            current = { id: unquoteYaml(id[1]) };
            continue;
        }
        const content = /^ {4}content: (.*)$/.exec(line);
        if (content && current) {
            current.content = unquoteYaml(content[1]);
            continue;
        }
        const status = /^ {4}status: (pending|done|skipped)$/.exec(line);
        if (status && current)
            current.status = status[1];
    }
    flush();
    return todos.length ? todos : undefined;
}
async function applyPlanMarkdownEdits(workspaceRoot, plan) {
    const mdPath = path.join(plansDir(workspaceRoot), `${plan.id}.plan.md`);
    const jsonPath = path.join(plansDir(workspaceRoot), `${plan.id}.json`);
    let mdTime = 0;
    let jsonTime = 0;
    try {
        mdTime = (await fs.stat(mdPath)).mtimeMs;
        jsonTime = (await fs.stat(jsonPath)).mtimeMs;
    }
    catch {
        return plan;
    }
    if (mdTime <= jsonTime)
        return plan;
    let text = '';
    try {
        text = await fs.readFile(mdPath, 'utf8');
    }
    catch {
        return plan;
    }
    const todos = parsePlanTodos(text);
    if (!todos)
        return plan;
    let changed = false;
    for (const item of plan.items) {
        const todo = todos.find(row => row.id === item.id);
        if (!todo || todo.status === item.status)
            continue;
        item.status = todo.status;
        changed = true;
    }
    if (changed)
        await writeInternalPlan(workspaceRoot, plan);
    return plan;
}
async function readCurrentPlan(workspaceRoot) {
    try {
        const dir = plansDir(workspaceRoot);
        const pointerRaw = await fs.readFile(path.join(dir, exports.CURRENT_POINTER), 'utf8');
        const pointer = JSON.parse(pointerRaw);
        if (!pointer.id)
            return undefined;
        const raw = await fs.readFile(path.join(dir, `${pointer.id}.json`), 'utf8');
        const plan = JSON.parse(raw);
        if (!plan.taskHash && plan.task)
            plan.taskHash = hashTask(plan.task);
        return await applyPlanMarkdownEdits(workspaceRoot, plan);
    }
    catch {
        return undefined;
    }
}
async function writeInternalPlan(workspaceRoot, plan) {
    const dir = await ensurePlansDir(workspaceRoot);
    const next = {
        ...plan,
        taskHash: plan.taskHash || hashTask(plan.task),
        updatedAt: new Date().toISOString(),
    };
    let existed = false;
    try {
        await fs.access(path.join(dir, `${next.id}.json`));
        existed = true;
    }
    catch {
        existed = false;
    }
    await fs.writeFile(path.join(dir, `${next.id}.json`), JSON.stringify(next, null, 2), 'utf8');
    await fs.writeFile(path.join(dir, exports.CURRENT_POINTER), JSON.stringify({ id: next.id }, null, 2), 'utf8');
    await (0, workRecords_1.savePlanRecord)(workspaceRoot, next);
    if ((0, stateDb_1.stateDbEnabled)() && next.sessionId) {
        try {
            (0, stateDb_1.recordPlanLink)(next.id, next.sessionId, existed ? 'edited' : 'created');
        }
        catch {
            /* the plan file is the source the model reads */
        }
    }
}
/** Move current plan to archive/ and clear the pointer. */
async function archiveCurrentPlan(workspaceRoot) {
    try {
        const dir = await ensurePlansDir(workspaceRoot);
        const pointerPath = path.join(dir, exports.CURRENT_POINTER);
        const pointerRaw = await fs.readFile(pointerPath, 'utf8');
        const pointer = JSON.parse(pointerRaw);
        if (!pointer.id) {
            await fs.writeFile(pointerPath, JSON.stringify({ id: null }, null, 2), 'utf8');
            await (0, workRecords_1.clearPlanRecord)(workspaceRoot);
            return;
        }
        const src = path.join(dir, `${pointer.id}.json`);
        let owner = '';
        try {
            const raw = JSON.parse(await fs.readFile(src, 'utf8'));
            owner = raw.sessionId || '';
        }
        catch {
            owner = '';
        }
        if ((0, stateDb_1.stateDbEnabled)() && owner) {
            try {
                (0, stateDb_1.recordPlanLink)(pointer.id, owner, 'referenced');
            }
            catch { /* link is optional */ }
        }
        const dest = path.join(dir, 'archive', `${pointer.id}.json`);
        try {
            await fs.rename(src, dest);
        }
        catch {
            try {
                const raw = await fs.readFile(src, 'utf8');
                await fs.writeFile(dest, raw, 'utf8');
                await fs.unlink(src);
            }
            catch {
                /* already gone */
            }
        }
        await fs.writeFile(pointerPath, JSON.stringify({ id: null }, null, 2), 'utf8');
        await (0, workRecords_1.clearPlanRecord)(workspaceRoot);
    }
    catch {
        /* best-effort */
    }
}
function sameOwner(plan, sessionId) {
    return !sessionId || !plan.sessionId || sessionId === plan.sessionId;
}
/**
 * The current plan while it has pending items and belongs to this session, whatever the
 * new message says. Finished plans and plans of another session are archived.
 */
async function resolveCurrentPlan(workspaceRoot, opts) {
    const plan = await readCurrentPlan(workspaceRoot);
    if (!plan)
        return undefined;
    if (!sameOwner(plan, opts.sessionId) || !plan.items.some(i => i.status === 'pending')) {
        await archiveCurrentPlan(workspaceRoot);
        return undefined;
    }
    return plan;
}
const MAX_PLAN_ITEMS = 100;
const MAX_ITEM_TITLE = 500;
function toItems(items) {
    return items.slice(0, MAX_PLAN_ITEMS).map((item, i) => ({
        id: String(i + 1),
        title: item.title.slice(0, MAX_ITEM_TITLE),
        status: item.status ?? 'pending',
        paths: item.paths?.map(p => p.replace(/\\/g, '/')).filter(Boolean),
    }));
}
/** `- [ ] title`, `- [x] title`, `- [-] title` (or `1. [ ] title`) lines of a checklist. */
function parsePlanChecklist(content) {
    const out = [];
    for (const line of String(content || '').split(/\r?\n/)) {
        const m = /^\s*(?:[-*]|\d+[.)])\s+\[([ xX-])\]\s+(.+)$/.exec(line);
        if (!m)
            continue;
        const box = m[1].toLowerCase();
        out.push({ title: m[2].trim(), status: box === 'x' ? 'done' : box === '-' ? 'skipped' : 'pending' });
    }
    return out;
}
/**
 * Save the task plan written by the model. The current plan of the same session is updated
 * in place (same id, same file); otherwise the old plan is archived and a new one starts.
 */
async function upsertTaskPlan(workspaceRoot, opts) {
    const checklist = parsePlanChecklist(opts.content);
    const items = checklist.length ? checklist : [{ title: opts.task || 'Plan', status: 'pending' }];
    const current = await readCurrentPlan(workspaceRoot);
    if (current && sameOwner(current, opts.sessionId)) {
        const plan = {
            ...current,
            task: opts.task.slice(0, 500) || current.task,
            body: opts.content,
            items: toItems(items),
        };
        await writeInternalPlan(workspaceRoot, plan);
        return { plan, updated: true };
    }
    if (current)
        await archiveCurrentPlan(workspaceRoot);
    const plan = await createInternalPlan(workspaceRoot, {
        task: opts.task,
        sessionId: opts.sessionId,
        items,
        body: opts.content,
    });
    return { plan, updated: false };
}
/** Create a plan from model-generated or harness items (no hard-coded stack seed). */
async function createInternalPlan(workspaceRoot, opts) {
    const items = toItems(opts.items);
    if (!items.length) {
        items.push({ id: '1', title: 'Implement the requested scaffold', status: 'pending' });
    }
    const plan = {
        version: 1,
        id: (0, crypto_1.randomUUID)().slice(0, 8),
        task: opts.task.slice(0, 500),
        taskHash: hashTask(opts.task),
        sessionId: opts.sessionId ?? undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        items,
        ...(opts.body ? { body: opts.body } : {}),
    };
    await writeInternalPlan(workspaceRoot, plan);
    return plan;
}
/**
 * Ensure a scaffold plan exists for this task/session.
 * Does not inject a hard-coded TS/Vite path list — callers should generate items
 * via a no-tools LLM call when paths are needed. Falls back to title-only items.
 */
async function ensureScaffoldPlan(workspaceRoot, task, sessionId, items) {
    if (!looksLikeScaffoldTask(task) && !items?.length)
        return undefined;
    const existing = await resolveCurrentPlan(workspaceRoot, { task, sessionId });
    if (existing && existing.items.some(i => i.status === 'pending')) {
        return existing;
    }
    if (!looksLikeScaffoldTask(task) && !items?.length)
        return undefined;
    return createInternalPlan(workspaceRoot, {
        task,
        sessionId,
        items: items?.length
            ? items
            : [
                { title: 'Identify project layout and create core config/entry files' },
                { title: 'Implement remaining modules' },
                { title: 'Verify build / install deps' },
            ],
    });
}
function formatPlanForPrompt(plan) {
    const current = plan.items.find(i => i.status === 'pending') ?? plan.items[plan.items.length - 1];
    const box = (s) => (s === 'done' ? 'x' : s === 'skipped' ? '-' : ' ');
    const lines = [
        '### Internal build plan (model-only; do not narrate this file to the user)',
        `Plan id: ${plan.id}`,
        `Focus now: [${current?.id}] ${current?.title ?? '(done)'}`,
        current?.paths?.length ? `Preferred paths: ${current.paths.join(', ')}` : '',
        'Checklist:',
        ...plan.items.map(i => `- [${box(i.status)}] ${i.title}${i.paths?.length ? ` (${i.paths.join(', ')})` : ''}`),
        'This plan is the authorization for every item on it. When the focused item is done, call wiki_write id=task-plan with this checklist and that item ticked `- [x]` (`- [-]` to skip it), then start the next item in the same turn. Do not ask the user to confirm between items.',
    ];
    return lines.filter(Boolean).join('\n');
}
function currentPlanItem(plan) {
    return plan.items.find(i => i.status === 'pending');
}
function samePlanPath(filePath, target) {
    const norm = filePath.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
    const t = target.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
    return norm === t || norm.endsWith('/' + t);
}
/** True when any item of the plan lists this path. */
function planListsPath(plan, filePath) {
    return plan.items.some(i => i.paths?.some(t => samePlanPath(filePath, t)));
}
/** True when mutate path is allowed by the current item's path gate (or gate is off). */
function pathAllowedByPlan(plan, filePath) {
    if (!plan)
        return true;
    const item = currentPlanItem(plan);
    if (!item?.paths?.length)
        return true;
    const norm = filePath.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
    if (norm.includes('.codeforge/plans'))
        return false;
    return item.paths.some(t => {
        const target = t.replace(/\\/g, '/').toLowerCase();
        return norm === target || norm.endsWith('/' + target) || norm.endsWith(target);
    });
}
/**
 * Mark the pending item done when all its listed paths were written. Items without paths
 * are marked by the model (wiki_write task-plan with `- [x]`), never by an unrelated write.
 * Returns the plan only when an item changed.
 */
async function advancePlanAfterWrites(workspaceRoot, writtenPaths, opts) {
    const plan = opts
        ? await resolveCurrentPlan(workspaceRoot, opts)
        : await readCurrentPlan(workspaceRoot);
    if (!plan)
        return undefined;
    const pending = plan.items.find(i => i.status === 'pending');
    if (!pending) {
        await archiveCurrentPlan(workspaceRoot);
        return plan;
    }
    const written = new Set([...writtenPaths].map(p => p.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase()));
    const targets = (pending.paths ?? []).map(p => p.replace(/\\/g, '/').toLowerCase());
    const hit = targets.length > 0 &&
        targets.every(t => [...written].some(w => w === t || w.endsWith('/' + t) || w.endsWith(t)));
    if (!hit)
        return undefined;
    pending.status = 'done';
    const owner = opts?.sessionId || plan.sessionId;
    if ((0, stateDb_1.stateDbEnabled)() && owner) {
        try {
            (0, stateDb_1.recordPlanLink)(plan.id, owner, 'built');
        }
        catch { /* link is optional */ }
    }
    const stillPending = plan.items.some(i => i.status === 'pending');
    if (!stillPending) {
        await writeInternalPlan(workspaceRoot, plan);
        await archiveCurrentPlan(workspaceRoot);
        return plan;
    }
    await writeInternalPlan(workspaceRoot, plan);
    return plan;
}
/** Parse model JSON for scaffold items. Returns undefined on invalid shape. */
function parseScaffoldPlanJson(raw) {
    const text = String(raw || '').trim();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start)
        return undefined;
    try {
        const obj = JSON.parse(text.slice(start, end + 1));
        if (!Array.isArray(obj.items) || !obj.items.length)
            return undefined;
        const items = obj.items
            .filter(i => typeof i?.title === 'string' && i.title.trim())
            .slice(0, 8)
            .map(i => ({
            title: String(i.title).trim(),
            paths: Array.isArray(i.paths)
                ? i.paths.filter((p) => typeof p === 'string' && !!p.trim())
                : undefined,
        }));
        return items.length ? items : undefined;
    }
    catch {
        return undefined;
    }
}
//# sourceMappingURL=internalPlans.js.map