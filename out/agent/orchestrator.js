"use strict";
/**
 * Orchestrator: the plan is harness state, not model memory.
 * One item per card (dependency order) or per planned step; each item runs as a clean sub-run
 * and is accepted by the oracle. Pure — fs is injected, no vscode.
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
exports.NO_EFFECT_ITEM_ERROR = exports.PLANNING_PROMPT = exports.MAX_ITEM_ATTEMPTS = exports.PLAN_FILE = void 0;
exports.parseDependsOn = parseDependsOn;
exports.cardTitle = cardTitle;
exports.findCards = findCards;
exports.orderCards = orderCards;
exports.selectCards = selectCards;
exports.mentionsCards = mentionsCards;
exports.shouldOrchestrateCards = shouldOrchestrateCards;
exports.wantsNewApp = wantsNewApp;
exports.planFromCards = planFromCards;
exports.parsePlanJson = parsePlanJson;
exports.planFromItems = planFromItems;
exports.nextItem = nextItem;
exports.summarizeReply = summarizeReply;
exports.itemPrompt = itemPrompt;
exports.runPlan = runPlan;
exports.formatPlanReport = formatPlanReport;
exports.loadPlan = loadPlan;
exports.savePlan = savePlan;
exports.resumablePlan = resumablePlan;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
exports.PLAN_FILE = '.CodeForge/memory/plan.json';
exports.MAX_ITEM_ATTEMPTS = 2;
const CARD_FILE = /^(C\d+)[\w .-]*\.md$/i;
function cardNum(id) {
    return Number(/\d+/.exec(id)?.[0] ?? 0);
}
/** `Depende de: C01, C02` / `Depends on: C01` → ['C01', 'C02']. */
function parseDependsOn(md) {
    const line = /^[\s>*_-]*(?:depende(?:s)?\s+de|depends\s+on|dependencies)\s*[:：]?\**\s*(.*)$/im.exec(md)?.[1] ?? '';
    return [...new Set([...line.matchAll(/\bC\d+\b/gi)].map(m => m[0].toUpperCase()))];
}
function cardTitle(md, id) {
    const h = /^#\s+(.+)$/m.exec(md)?.[1]?.trim();
    return h || id;
}
/** Cards in `docs/`, `docs/cards/` and the workspace root, named `C<n>...md`. */
function findCards(root, fsx) {
    const found = new Map();
    for (const dir of ['docs', 'docs/cards', 'cards', '']) {
        const abs = dir ? path.join(root, dir) : root;
        if (dir && !fsx.isDir(abs))
            continue;
        for (const name of fsx.list(abs)) {
            const m = CARD_FILE.exec(name);
            if (!m)
                continue;
            const id = m[1].toUpperCase();
            if (found.has(id))
                continue;
            const rel = dir ? `${dir}/${name}` : name;
            const content = fsx.readText(path.join(root, rel));
            if (content !== undefined)
                found.set(id, { id, path: rel, content });
        }
    }
    return [...found.values()].sort((a, b) => cardNum(a.id) - cardNum(b.id));
}
/** Topological order by "Depends on:"; ties and cycles fall back to card number. */
function orderCards(cards) {
    const byId = new Map(cards.map(c => [c.id, c]));
    const deps = new Map(cards.map(c => [c.id, parseDependsOn(c.content).filter(d => byId.has(d) && d !== c.id)]));
    const done = new Set();
    const out = [];
    const pending = [...cards].sort((a, b) => cardNum(a.id) - cardNum(b.id));
    while (pending.length) {
        const idx = pending.findIndex(c => (deps.get(c.id) ?? []).every(d => done.has(d)));
        const next = pending.splice(idx >= 0 ? idx : 0, 1)[0];
        done.add(next.id);
        out.push(next);
    }
    return out;
}
/** Cards named in the request (`C03`, `C01 a C05`, `C02-C04`, `docs/C01.md` to `docs/C05.md`); all cards when none are named. */
function selectCards(task, cards) {
    const wanted = new Set();
    // Allow path/backtick noise: `docs/C01.md` to `docs/C05.md`, C01.md–C05, etc.
    for (const m of task.matchAll(/\bC(\d+)(?:\.md)?[`'"]?\s*(?:a|-|–|to|até|ate|\.\.)\s*(?:[`'"]?(?:docs\/)?)?C?(\d+)\b/gi)) {
        const [from, to] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y);
        for (let n = from; n <= to; n++)
            wanted.add(n);
    }
    for (const m of task.matchAll(/\bC(\d+)\b/gi))
        wanted.add(Number(m[1]));
    if (!wanted.size)
        return cards;
    return cards.filter(c => wanted.has(cardNum(c.id)));
}
function mentionsCards(task) {
    return /\bcards?\b|\bC\d{2,}\b|docs\/C\d/i.test(task);
}
/**
 * Multi-card work should run as isolated sub-runs (one card per agent loop).
 * Forced = slash `/cards` / `/plan-run`. Auto = task mentions cards and ≥2 cards exist.
 */
function shouldOrchestrateCards(task, cardCount, forced, autoMinCards = 2) {
    if (forced)
        return cardCount >= 1;
    return cardCount >= autoMinCards && mentionsCards(task);
}
function wantsNewApp(task) {
    return /\b(cria|criar|crie|create|build|scaffold|gera|gerar|desenvolv\w*)\b[\s\S]{0,60}\b(aplica[çc][ãa]o|app|application|api|solution|projeto|project|sistema|system)\b/i.test(task);
}
function planFromCards(task, cards, hasOracle, now = new Date()) {
    const ids = new Set(cards.map(c => c.id));
    return {
        version: 1,
        task,
        origin: 'cards',
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        items: cards.map(c => ({
            id: c.id,
            title: cardTitle(c.content, c.id),
            source: c.path,
            acceptance: hasOracle ? 'oracle' : 'checks',
            dependsOn: parseDependsOn(c.content).filter(d => ids.has(d)),
            status: 'pending',
            attempts: 0,
        })),
    };
}
/** Items from the planning step: `{"items":[{"title","acceptance"}]}` or a bare array. */
function parsePlanJson(text) {
    const t = String(text || '');
    const candidates = [/```(?:json)?\s*([\s\S]*?)```/i.exec(t)?.[1], /\{[\s\S]*\}/.exec(t)?.[0], /\[[\s\S]*\]/.exec(t)?.[0]];
    for (const c of candidates) {
        if (!c)
            continue;
        try {
            const parsed = JSON.parse(c);
            const arr = Array.isArray(parsed)
                ? parsed
                : Array.isArray(parsed.items)
                    ? parsed.items
                    : undefined;
            if (!arr)
                continue;
            const items = arr
                .map(x => {
                const o = (typeof x === 'string' ? { title: x } : x);
                const title = String(o.title ?? o.name ?? '').trim();
                const criteria = String(o.acceptance ?? o.criteria ?? o.done ?? '').trim();
                return { title, criteria };
            })
                .filter(x => x.title);
            if (items.length)
                return items;
        }
        catch {
            /* try next candidate */
        }
    }
    return undefined;
}
function planFromItems(task, items, hasOracle, now = new Date()) {
    return {
        version: 1,
        task,
        origin: 'planned',
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        items: items.map((x, i) => ({
            id: `P${String(i + 1).padStart(2, '0')}`,
            title: x.title,
            acceptance: hasOracle ? 'oracle' : 'checks',
            criteria: x.criteria || undefined,
            dependsOn: i > 0 ? [`P${String(i).padStart(2, '0')}`] : [],
            status: 'pending',
            attempts: 0,
        })),
    };
}
const PLANNING_PROMPT = (task) => [
    'Break this request into 3–8 implementation steps, each small enough to finish and verify on its own.',
    'Explore the workspace as needed, then reply with JSON only:',
    '{"items":[{"title":"<what to build>","acceptance":"<how to tell it is done>"}]}',
    '',
    `Request: ${task}`,
].join('\n');
exports.PLANNING_PROMPT = PLANNING_PROMPT;
/** Next runnable item: pending, every dependency done. Undefined when finished or stuck. */
function nextItem(plan) {
    const status = new Map(plan.items.map(i => [i.id, i.status]));
    return plan.items.find(i => (i.status === 'pending' || i.status === 'running') && i.dependsOn.every(d => (status.get(d) ?? 'done') === 'done'));
}
function summarizeReply(reply, maxLines = 5) {
    const lines = String(reply || '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(l => l && !/^#{1,6}\s*$/.test(l) && !/^```/.test(l));
    const head = lines.slice(0, maxLines).map(l => (l.length > 200 ? `${l.slice(0, 200)}…` : l));
    if (lines.length > maxLines)
        head.push(`…[+${lines.length - maxLines} lines]`);
    return head.join('\n');
}
/** Clean-context prompt for one item: the card (whole), finished items, acceptance. */
function itemPrompt(plan, item, opts) {
    const idx = plan.items.indexOf(item) + 1;
    const done = plan.items.filter(i => i.status === 'done');
    const parts = [
        `Item ${idx} of ${plan.items.length}: ${item.id} — ${item.title}`,
        `Overall request: ${plan.task}`,
    ];
    if (item.source)
        parts.push('', `Card \`${item.source}\`:`, '', (opts.cardContent ?? '').trim());
    if (item.criteria)
        parts.push('', `Acceptance: ${item.criteria}`);
    if (opts.conventionsPath)
        parts.push('', `Project conventions: \`${opts.conventionsPath}\`.`);
    if (done.length) {
        parts.push('', 'Already done (code is in the workspace):');
        for (const d of done)
            parts.push(`- ${d.id} ${d.title}${d.summary ? `: ${d.summary.split('\n')[0]}` : ''}`);
    }
    if (item.lastError)
        parts.push('', 'The previous attempt ended with:', item.lastError);
    parts.push('', item.acceptance === 'oracle'
        ? `Scope: only this item. It is done when the build/test is green${opts.oracleCommands?.length ? ` (${opts.oracleCommands.join(' → ')})` : ''} and the criteria above hold.`
        : 'Scope: only this item. It is done when the criteria above hold.', 'Finish with a summary of up to 5 lines, or `blocked: <reason>` if it cannot be done.');
    return parts.join('\n');
}
/** Item sub-run that ended without any successful edit/write/shell: the item is not done. */
exports.NO_EFFECT_ITEM_ERROR = 'The previous attempt replied without changing any file or running any command, so this item is not implemented yet. Implement it with tools (edit/write), then run the build/test.';
/** Run items until done, blocked or cancelled. Stops at the first blocked item. */
async function runPlan(plan, deps) {
    const maxAttempts = deps.maxAttempts ?? exports.MAX_ITEM_ATTEMPTS;
    const touch = async () => {
        plan.updatedAt = new Date().toISOString();
        await deps.save(plan);
        deps.onUpdate?.(plan);
    };
    for (;;) {
        if (deps.cancelled())
            break;
        const item = nextItem(plan);
        if (!item)
            break;
        item.status = 'running';
        item.attempts += 1;
        await touch();
        let outcome;
        try {
            outcome = await deps.runItem(item, plan);
        }
        catch (e) {
            outcome = { ok: false, reply: '', error: e instanceof Error ? e.message : String(e) };
        }
        item.summary = summarizeReply(outcome.reply);
        if (outcome.ok) {
            item.status = 'done';
            item.lastError = undefined;
        }
        else if (outcome.blocked || item.attempts >= maxAttempts || deps.cancelled()) {
            item.status = deps.cancelled() && !outcome.blocked ? 'pending' : 'blocked';
            item.lastError = outcome.blocked ? `blocked: ${outcome.blocked}` : outcome.error;
            await touch();
            break;
        }
        else {
            item.status = 'pending';
            item.lastError = outcome.error;
        }
        await touch();
    }
    return plan;
}
/** User-facing progress summary — sounds like work done, not harness machinery. */
function formatPlanReport(plan) {
    const done = plan.items.filter(i => i.status === 'done').length;
    const total = plan.items.length;
    const icon = { done: '✓', blocked: '✗', running: '…', pending: '·' };
    const lines = [`Progress (${done}/${total} done):`];
    for (const i of plan.items) {
        const retry = i.attempts > 1 && i.status !== 'done' ? ' (retried)' : '';
        lines.push(`${icon[i.status]} ${i.title}${retry}`);
        if (i.summary && i.status === 'done') {
            lines.push(...i.summary.split('\n').slice(0, 2).map(l => `    ${l}`));
        }
    }
    const blocked = plan.items.find(i => i.status === 'blocked');
    if (blocked) {
        lines.push('', `${blocked.id} is blocked${blocked.lastError ? `:\n${blocked.lastError}` : '.'}`, '', 'I stopped on this part so we can decide: retry it, adjust the card, or continue manually.');
    }
    else if (plan.items.some(i => i.status !== 'done')) {
        lines.push('', 'Stopped mid-way — say continue (or `/cards`) to pick up where we left off.');
    }
    else {
        lines.push('', `All ${total} parts are done.`);
    }
    return lines.join('\n');
}
// --- persistence -----------------------------------------------------------
function loadPlan(root) {
    try {
        const p = JSON.parse(fs.readFileSync(path.join(root, exports.PLAN_FILE), 'utf8'));
        return p?.version === 1 && Array.isArray(p.items) ? p : undefined;
    }
    catch {
        return undefined;
    }
}
function savePlan(root, plan) {
    const file = path.join(root, exports.PLAN_FILE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(plan, null, 2), 'utf8');
}
/** Resume an unfinished plan over the same items; blocked items get another try. */
function resumablePlan(existing, fresh) {
    if (!existing || existing.origin !== fresh.origin)
        return undefined;
    const a = existing.items.map(i => i.id).join(',');
    const b = fresh.items.map(i => i.id).join(',');
    if (a !== b || existing.items.every(i => i.status === 'done'))
        return undefined;
    for (const i of existing.items) {
        if (i.status === 'blocked' || i.status === 'running') {
            i.status = 'pending';
            i.attempts = 0;
        }
    }
    return existing;
}
//# sourceMappingURL=orchestrator.js.map