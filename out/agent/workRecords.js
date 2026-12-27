"use strict";
/**
 * Durable workspace memory for the model: one markdown file per checkpoint
 * and a current plan file. The chat can hide the same text; the next turn
 * reads it back from `.CodeForge/memory/records/`.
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
exports.PLAN_RECORD = exports.LATEST_RECORD = exports.RECORDS_DIRNAME = void 0;
exports.recordsDir = recordsDir;
exports.recordDigest = recordDigest;
exports.saveWorkRecord = saveWorkRecord;
exports.renderPlanMarkdown = renderPlanMarkdown;
exports.renderPlanFile = renderPlanFile;
exports.savePlanRecord = savePlanRecord;
exports.clearPlanRecord = clearPlanRecord;
exports.formatWorkRecordsForPrompt = formatWorkRecordsForPrompt;
const crypto_1 = require("crypto");
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const structuredCompaction_1 = require("./structuredCompaction");
const paths_1 = require("../storage/paths");
exports.RECORDS_DIRNAME = 'records';
exports.LATEST_RECORD = 'latest.md';
exports.PLAN_RECORD = 'plan.md';
const KEEP_CHECKPOINTS = 30;
const PROMPT_BODY_CAP = 4500;
function recordsDir(workspaceRoot) {
    return path.join((0, paths_1.projectMemoryDir)(workspaceRoot), exports.RECORDS_DIRNAME);
}
function recordDigest(body) {
    return (0, crypto_1.createHash)('sha256').update(body.trim()).digest('hex').slice(0, 16);
}
async function ensureRecordsGitignore(dir) {
    const gitignore = path.join(dir, '.gitignore');
    try {
        await fs.access(gitignore);
    }
    catch {
        await fs.writeFile(gitignore, '*\n!.gitignore\n', 'utf8');
    }
}
function slugFrom(body, task) {
    const objective = body.match(/## Objective\s*\n-\s*(.+)/)?.[1];
    const raw = (objective || task || 'record').slice(0, 48);
    const slug = raw
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    return slug || 'record';
}
function stamp(now = new Date()) {
    return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}
function frontmatter(fields) {
    const lines = Object.entries(fields).map(([k, v]) => `${k}: ${v.replace(/\n/g, ' ')}`);
    return `---\n${lines.join('\n')}\n---\n\n`;
}
function readField(md, key) {
    const m = md.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    return m?.[1]?.trim() ?? '';
}
async function listCheckpointFiles(dir) {
    try {
        const names = await fs.readdir(dir);
        return names.filter(n => /^\d{8}T.+\.md$/.test(n)).sort().reverse();
    }
    catch {
        return [];
    }
}
/**
 * Write a structured checkpoint. Identical body does not create another file.
 * Returns the dated path, or undefined when the body is not a checkpoint.
 */
async function saveWorkRecord(workspaceRoot, input) {
    const body = String(input.body || '').trim();
    if (!workspaceRoot || !(0, structuredCompaction_1.looksLikeStructuredSummary)(body))
        return undefined;
    try {
        const dir = await (0, paths_1.ensureDir)(recordsDir(workspaceRoot));
        await ensureRecordsGitignore(dir);
        const digest = recordDigest(body);
        const latestPath = path.join(dir, exports.LATEST_RECORD);
        try {
            const latest = await fs.readFile(latestPath, 'utf8');
            if (readField(latest, 'digest') === digest) {
                const source = readField(latest, 'source');
                return source ? path.join(dir, source) : latestPath;
            }
        }
        catch {
            /* first record */
        }
        const name = `${stamp()}-${digest.slice(0, 8)}-${slugFrom(body, input.task)}.md`;
        const savedAt = new Date().toISOString();
        const fields = {
            kind: 'checkpoint',
            updated: savedAt,
            digest,
            task: (input.task || '').slice(0, 200),
        };
        if (input.sessionId)
            fields.session = input.sessionId;
        const dated = frontmatter(fields) + body + '\n';
        await fs.writeFile(path.join(dir, name), dated, 'utf8');
        const latest = frontmatter({ ...fields, source: name }) + body + '\n';
        await fs.writeFile(latestPath, latest, 'utf8');
        const old = (await listCheckpointFiles(dir)).slice(KEEP_CHECKPOINTS);
        await Promise.all(old.map(n => fs.unlink(path.join(dir, n)).catch(() => undefined)));
        return path.join(dir, name);
    }
    catch {
        return undefined;
    }
}
function renderPlanMarkdown(plan) {
    const items = plan.items.map(item => {
        const box = item.status === 'done' ? 'x' : item.status === 'skipped' ? '-' : ' ';
        const paths = item.paths?.length ? ` — ${item.paths.join(', ')}` : '';
        return `- [${box}] ${item.id}. ${item.title}${paths}`;
    });
    return [
        '# Plan',
        '',
        `Id: ${plan.id}`,
        `Updated: ${plan.updatedAt}`,
        '',
        '## Task',
        plan.task.trim() || '(none)',
        '',
        '## Items',
        ...items,
        '',
        ...(plan.body?.trim() ? ['## Plan text', plan.body.trim(), ''] : []),
    ].join('\n');
}
/** YAML plan the user can edit. Status values match InternalPlanItemStatus. */
function renderPlanFile(plan) {
    const name = JSON.stringify(plan.task.trim().slice(0, 80) || plan.id);
    const overview = JSON.stringify(plan.task.trim() || plan.id);
    const todos = plan.items
        .map(item => {
        const status = item.status === 'done' || item.status === 'skipped' ? item.status : 'pending';
        return [
            `  - id: ${JSON.stringify(item.id)}`,
            `    content: ${JSON.stringify(item.title)}`,
            `    status: ${status}`,
        ].join('\n');
    })
        .join('\n');
    return `---\nname: ${name}\noverview: ${overview}\ntodos:\n${todos}\n---\n\n${renderPlanMarkdown(plan)}`;
}
/** Overwrite the current plan markdown. Dated copy keeps the history. */
async function savePlanRecord(workspaceRoot, plan) {
    if (!workspaceRoot || !plan.items.length)
        return;
    try {
        const dir = await (0, paths_1.ensureDir)(recordsDir(workspaceRoot));
        await ensureRecordsGitignore(dir);
        const body = renderPlanMarkdown(plan);
        const datedName = `plan-${plan.id}.md`;
        const wrapped = frontmatter({
            kind: 'plan',
            updated: plan.updatedAt,
            id: plan.id,
        }) + body;
        await fs.writeFile(path.join(dir, datedName), wrapped, 'utf8');
        await fs.writeFile(path.join(dir, exports.PLAN_RECORD), frontmatter({ kind: 'plan', updated: plan.updatedAt, id: plan.id, source: datedName }) +
            `Pointer: .CodeForge/plans/${plan.id}.plan.md\n\n` +
            body, 'utf8');
        const planFile = path.join(workspaceRoot, '.CodeForge', 'plans', `${plan.id}.plan.md`);
        await fs.mkdir(path.dirname(planFile), { recursive: true });
        await fs.writeFile(planFile, renderPlanFile(plan), 'utf8');
    }
    catch {
        /* the JSON plan already landed; the markdown copy is best-effort */
    }
}
async function clearPlanRecord(workspaceRoot) {
    if (!workspaceRoot)
        return;
    await fs.unlink(path.join(recordsDir(workspaceRoot), exports.PLAN_RECORD)).catch(() => undefined);
}
function stripFrontmatter(md) {
    if (!md.startsWith('---\n'))
        return md.trim();
    const end = md.indexOf('\n---\n', 4);
    if (end < 0)
        return md.trim();
    return md.slice(end + 5).trim();
}
function sameSession(recorded, current) {
    return Boolean(current && recorded && recorded === current);
}
/** Prompt block for this chat's checkpoint. Empty for another chat. */
async function formatWorkRecordsForPrompt(workspaceRoot, opts) {
    if (!workspaceRoot)
        return '';
    const dir = recordsDir(workspaceRoot);
    let latestRaw = '';
    try {
        latestRaw = await fs.readFile(path.join(dir, exports.LATEST_RECORD), 'utf8');
    }
    catch {
        latestRaw = '';
    }
    const latest = latestRaw ? stripFrontmatter(latestRaw) : '';
    const digest = latestRaw ? readField(latestRaw, 'digest') : '';
    const ownsCheckpoint = sameSession(readField(latestRaw, 'session'), opts?.sessionId);
    // Another chat gets nothing. The user resumes that chat from history; rules stay in AGENTS.md.
    if (!latest || !ownsCheckpoint)
        return '';
    const skipCheckpoint = Boolean(opts?.skipCheckpointDigest && digest && digest === opts.skipCheckpointDigest);
    const lines = [
        '## Work records',
        'Checkpoint of this chat. The user message is the request.',
    ];
    lines.push('', '### Checkpoint for this session', `File: .CodeForge/memory/${exports.RECORDS_DIRNAME}/${exports.LATEST_RECORD}`);
    if (skipCheckpoint) {
        lines.push('Same text as the rolling summary. Read the file only if a detail is missing.');
    }
    else {
        lines.push(latest.length > PROMPT_BODY_CAP ? `${latest.slice(0, PROMPT_BODY_CAP)}\n…` : latest);
    }
    let text = lines.join('\n');
    const cap = opts?.maxChars;
    if (cap && cap > 0 && text.length > cap) {
        text = `${text.slice(0, Math.max(0, cap - 2))}\n…`;
    }
    return text;
}
//# sourceMappingURL=workRecords.js.map