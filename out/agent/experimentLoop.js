"use strict";
/**
 * Karpathy-style experiment loop: locked score paths, round log, method coach.
 * Pure path/lock helpers are unit-testable without vscode.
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
exports.HABIT_PROBATION_FEATURES = exports.HABIT_MAX_CHARS = exports.MAX_ACTIVE_HABITS = exports.HABITS_REL = exports.HOW_TO_WORK_REL = exports.RESULTS_JSONL_REL = exports.ORACLE_JSON_REL = exports.CHECKS_LOCK_REL = void 0;
exports.normalizeRelPath = normalizeRelPath;
exports.parseChecksLock = parseChecksLock;
exports.isLockableCheckPath = isLockableCheckPath;
exports.collectLockablePaths = collectLockablePaths;
exports.formatChecksLock = formatChecksLock;
exports.writeChecksLock = writeChecksLock;
exports.lockedScorePaths = lockedScorePaths;
exports.isLockedScorePath = isLockedScorePath;
exports.pathsTouchedByTool = pathsTouchedByTool;
exports.shellMentionsLockedPath = shellMentionsLockedPath;
exports.isHowToWorkPath = isHowToWorkPath;
exports.planMayWritePath = planMayWritePath;
exports.denyExperimentMutation = denyExperimentMutation;
exports.formatRoundResultLine = formatRoundResultLine;
exports.parseRoundResults = parseRoundResults;
exports.emptyHabitsFile = emptyHabitsFile;
exports.parseHabitsFile = parseHabitsFile;
exports.featureKeyFromLock = featureKeyFromLock;
exports.undoRate = undoRate;
exports.shouldRunCoach = shouldRunCoach;
exports.coachTaskPrompt = coachTaskPrompt;
exports.parseCoachHabit = parseCoachHabit;
exports.habitIsDuplicate = habitIsDuplicate;
exports.addHabitOnProbation = addHabitOnProbation;
exports.readHabitsFile = readHabitsFile;
exports.writeHabitsAndSkill = writeHabitsAndSkill;
exports.applyCoachReply = applyCoachReply;
exports.renderHowToWork = renderHowToWork;
exports.advanceHabitProbation = advanceHabitProbation;
exports.experimentSystemHint = experimentSystemHint;
exports.readChecksLock = readChecksLock;
exports.experimentActive = experimentActive;
exports.appendRoundResult = appendRoundResult;
exports.readRoundResults = readRoundResults;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const harnessRevision_1 = require("./harnessRevision");
/** Pure copy of guardrailEngine.isTestFilePath — keeps this module free of vscode. */
function isTestFilePath(pathArg) {
    const p = String(pathArg ?? '').replace(/\\/g, '/');
    return (/\/tests?\//i.test(p) ||
        /\.(tests?|spec)\.[^.]+$/i.test(p) ||
        /[\\/][^/]*Tests?[\\/]/i.test(p) ||
        /[\\/][^/]*Test\.[^/]+$/i.test(p));
}
exports.CHECKS_LOCK_REL = '.CodeForge/loop/checks.lock';
exports.ORACLE_JSON_REL = '.CodeForge/oracle.json';
exports.RESULTS_JSONL_REL = '.CodeForge/loop/results.jsonl';
exports.HOW_TO_WORK_REL = '.CodeForge/skills/how-to-work/SKILL.md';
exports.HABITS_REL = '.CodeForge/loop/habits.json';
exports.MAX_ACTIVE_HABITS = 5;
exports.HABIT_MAX_CHARS = 300;
exports.HABIT_PROBATION_FEATURES = 3;
function normalizeRelPath(p) {
    const raw = String(p ?? '')
        .replace(/\\/g, '/')
        .replace(/^\.\//, '')
        .replace(/\/+/g, '/')
        .replace(/^\//, '')
        .trim();
    if (!raw)
        return '';
    const parts = [];
    for (const seg of raw.split('/')) {
        if (!seg || seg === '.')
            continue;
        if (seg === '..') {
            if (parts.length)
                parts.pop();
            continue;
        }
        parts.push(seg);
    }
    return parts.join('/');
}
function parseChecksLock(text) {
    try {
        const cfg = JSON.parse(text);
        if (!Array.isArray(cfg.paths))
            return undefined;
        const paths = cfg.paths.map(String).map(normalizeRelPath).filter(Boolean);
        if (!paths.length)
            return undefined;
        return {
            paths,
            ...(typeof cfg.feature === 'string' && cfg.feature.trim()
                ? { feature: cfg.feature.trim().slice(0, 200) }
                : {}),
            ...(typeof cfg.lockedAt === 'string' && cfg.lockedAt.trim()
                ? { lockedAt: cfg.lockedAt.trim() }
                : {}),
        };
    }
    catch {
        return undefined;
    }
}
/**
 * Paths written in plan that become the score for this feature.
 * Excludes the lock file and the results log themselves.
 */
function isLockableCheckPath(relPath) {
    const n = normalizeRelPath(relPath);
    if (!n)
        return false;
    const lower = n.toLowerCase();
    if (lower === normalizeRelPath(exports.CHECKS_LOCK_REL).toLowerCase())
        return false;
    if (lower === normalizeRelPath(exports.RESULTS_JSONL_REL).toLowerCase())
        return false;
    if (lower.startsWith('.codeforge/loop/'))
        return true;
    if (lower === normalizeRelPath(exports.ORACLE_JSON_REL).toLowerCase())
        return true;
    if (isTestFilePath(n))
        return true;
    return false;
}
/** Deduped lockable paths from files written during a plan turn. */
function collectLockablePaths(written) {
    const seen = new Set();
    const out = [];
    for (const raw of written) {
        const n = normalizeRelPath(raw);
        if (!n || !isLockableCheckPath(n))
            continue;
        const key = n.toLowerCase();
        if (seen.has(key))
            continue;
        seen.add(key);
        out.push(n);
    }
    return out.sort((a, b) => a.localeCompare(b));
}
function formatChecksLock(lock) {
    return JSON.stringify({
        paths: lock.paths.map(normalizeRelPath).filter(Boolean),
        ...(lock.feature ? { feature: lock.feature } : {}),
        ...(lock.lockedAt ? { lockedAt: lock.lockedAt } : {}),
    }, null, 2) + '\n';
}
/** Write `.CodeForge/loop/checks.lock` for the current feature (auto-approve). */
async function writeChecksLock(workspaceRoot, paths, opts) {
    if (!workspaceRoot)
        return undefined;
    const lockPaths = collectLockablePaths(paths);
    if (!lockPaths.length)
        return undefined;
    const lock = {
        paths: lockPaths,
        ...(opts?.feature ? { feature: opts.feature.slice(0, 200) } : {}),
        lockedAt: new Date().toISOString(),
    };
    const file = path.join(workspaceRoot, exports.CHECKS_LOCK_REL);
    await (0, paths_1.ensureDir)(path.dirname(file));
    await fs.writeFile(file, formatChecksLock(lock), 'utf8');
    return lock;
}
/** Always-locked score files plus paths listed in the lock. */
function lockedScorePaths(lock) {
    const set = new Set([
        normalizeRelPath(exports.CHECKS_LOCK_REL),
        normalizeRelPath(exports.ORACLE_JSON_REL),
        ...lock.paths.map(normalizeRelPath),
    ]);
    return [...set];
}
function isLockedScorePath(relPath, locked) {
    const n = normalizeRelPath(relPath).toLowerCase();
    if (!n)
        return false;
    return locked.some(p => normalizeRelPath(p).toLowerCase() === n);
}
/** Paths mentioned in apply_patch body (*** Update/Add/Delete File: …). */
function pathsFromPatchText(patch) {
    const out = [];
    const re = /^\*\*\*\s+(?:Update|Add|Delete|Move)\s+File:\s*(.+)$/gim;
    let m;
    while ((m = re.exec(String(patch || ''))) !== null) {
        const p = normalizeRelPath(m[1].trim());
        if (p)
            out.push(p);
    }
    return out;
}
/** Paths a mutating tool would touch. */
function pathsTouchedByTool(tool, args) {
    switch (tool) {
        case 'write':
        case 'edit':
        case 'delete':
            return [normalizeRelPath(String(args.path ?? ''))].filter(Boolean);
        case 'apply_patch': {
            const fromArg = normalizeRelPath(String(args.path ?? ''));
            const fromBody = pathsFromPatchText(String(args.patch ?? args.patchText ?? args.patch_text ?? ''));
            const seen = new Set();
            const out = [];
            for (const p of [fromArg, ...fromBody]) {
                if (!p)
                    continue;
                const key = p.toLowerCase();
                if (seen.has(key))
                    continue;
                seen.add(key);
                out.push(p);
            }
            return out;
        }
        case 'rename': {
            const oldP = normalizeRelPath(String(args.oldPath ?? args.path ?? ''));
            const newP = normalizeRelPath(String(args.newPath ?? args.to ?? ''));
            return [oldP, newP].filter(Boolean);
        }
        default:
            return [];
    }
}
/** True when a shell command mentions a locked relative path (slash or backslash). */
function shellMentionsLockedPath(command, locked) {
    const cmd = String(command ?? '');
    if (!cmd.trim() || !locked.length)
        return false;
    const lower = cmd.toLowerCase().replace(/\\/g, '/');
    return locked.some(p => {
        const n = normalizeRelPath(p).toLowerCase();
        if (!n)
            return false;
        if (lower.includes(n))
            return true;
        const base = n.split('/').pop() ?? '';
        // Only match basename when it is distinctive (lock/oracle/skill names).
        if (base === 'checks.lock' || base === 'oracle.json' || base === 'skill.md') {
            return lower.includes(base);
        }
        return false;
    });
}
function isHowToWorkPath(relPath) {
    return normalizeRelPath(relPath).toLowerCase() === normalizeRelPath(exports.HOW_TO_WORK_REL).toLowerCase();
}
/** Plan may draft checks / lock / oracle before and after approval. */
function planMayWritePath(relPath, locked) {
    const n = normalizeRelPath(relPath);
    if (!n)
        return false;
    const lower = n.toLowerCase();
    if (lower.startsWith('.codeforge/loop/'))
        return true;
    if (lower === normalizeRelPath(exports.ORACLE_JSON_REL).toLowerCase())
        return true;
    if (isLockedScorePath(n, locked))
        return true;
    if (isTestFilePath(n))
        return true;
    return false;
}
/**
 * Deny message when build tries to edit the score, or coach leaves how-to-work,
 * or plan writes outside the check surface.
 */
function denyExperimentMutation(tool, args, opts) {
    if (opts.coachMode) {
        if (tool === 'shell' ||
            tool === 'dotnet' ||
            tool === 'delete' ||
            tool === 'rename' ||
            tool === 'write' ||
            tool === 'edit' ||
            tool === 'apply_patch') {
            return `Not run: coach mode is JSON-only (habits are written by the harness).`;
        }
        return null;
    }
    if (opts.planMode) {
        if (tool === 'write' || tool === 'edit' || tool === 'apply_patch' || tool === 'delete' || tool === 'rename') {
            const paths = pathsTouchedByTool(tool, args);
            if (!paths.length || paths.some(p => !planMayWritePath(p, opts.locked))) {
                return `Not run: in Plan mode write only checks, ${exports.CHECKS_LOCK_REL}, or ${exports.ORACLE_JSON_REL}.`;
            }
        }
        return null;
    }
    if (!opts.experimentActive || !opts.locked.length)
        return null;
    if (tool === 'shell') {
        if (shellMentionsLockedPath(String(args.command ?? ''), opts.locked)) {
            return `Not run: shell must not touch locked score paths (${opts.locked.slice(0, 4).join(', ')}).`;
        }
        return null;
    }
    if (tool === 'write' || tool === 'edit' || tool === 'apply_patch' || tool === 'delete' || tool === 'rename') {
        const paths = pathsTouchedByTool(tool, args);
        const hit = paths.find(p => isLockedScorePath(p, opts.locked));
        if (hit) {
            return `Not run: "${hit}" is a locked score path (experiment loop).`;
        }
    }
    return null;
}
function formatRoundResultLine(r) {
    return JSON.stringify({
        kept: r.kept,
        ...(r.feature ? { feature: r.feature } : {}),
        ...(r.commands?.length ? { commands: r.commands } : {}),
        ...(r.failedTests?.length ? { failedTests: r.failedTests } : {}),
        ...(r.errors?.length ? { errors: r.errors } : {}),
        ...(r.files?.length ? { files: r.files } : {}),
        at: r.at,
    });
}
function parseRoundResults(text) {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) {
        const t = line.trim();
        if (!t)
            continue;
        try {
            const row = JSON.parse(t);
            if (typeof row.kept === 'boolean' && typeof row.at === 'string') {
                out.push(row);
            }
        }
        catch {
            /* skip */
        }
    }
    return out;
}
function emptyHabitsFile() {
    return { version: 1, habits: [], coachedFeatures: [] };
}
function parseHabitsFile(text) {
    try {
        const raw = JSON.parse(text);
        return {
            version: 1,
            habits: Array.isArray(raw.habits) ? (raw.habits) : [],
            coachedFeatures: Array.isArray(raw.coachedFeatures)
                ? raw.coachedFeatures.map(String)
                : [],
        };
    }
    catch {
        return emptyHabitsFile();
    }
}
function featureKeyFromLock(lock) {
    return `${lock.feature || 'feature'}@${lock.lockedAt || 'unknown'}`;
}
function undoRate(rounds, feature) {
    const rows = feature
        ? rounds.filter(r => !feature || r.feature === feature)
        : rounds;
    if (!rows.length)
        return 0;
    const undone = rows.filter(r => r.kept === false).length;
    return undone / rows.length;
}
/** Coach runs at most once per feature key, and only when that feature had an undone round. */
function shouldRunCoach(rounds, opts) {
    if (!rounds.length)
        return false;
    const latest = rounds[rounds.length - 1];
    const feature = latest.feature;
    const key = opts?.featureKey || feature || '';
    if (key && opts?.coachedFeatures?.includes(key))
        return false;
    const forFeature = [];
    for (let i = rounds.length - 1; i >= 0; i--) {
        const row = rounds[i];
        if (feature && row.feature && row.feature !== feature)
            break;
        forFeature.unshift(row);
    }
    return forFeature.some(r => r.kept === false);
}
function coachTaskPrompt(rounds, feature) {
    const recent = rounds.slice(-12);
    const body = recent.map(formatRoundResultLine).join('\n');
    return [
        'You are the experiment-loop method coach.',
        `Feature just finished: ${feature}`,
        'Reply with one JSON object only. No tools, no markdown fences.',
        'Schema: {"rounds":[{"id":"r1","change":"...","observed":"...","verdict":"helped|hurt|no observed effect|confounded"}],"habit":{"cue":"...","habit":"...","evidence":["r1"],"confidence":"medium"} }',
        'Or {"rounds":[...],"habit":"NO_ENTRY"} when nothing transfers.',
        'A habit resting only on confounded rounds is invalid — use NO_ENTRY.',
        `Habit text is at most ${exports.HABIT_MAX_CHARS} characters. Cue is the situation shape, not this feature's facts.`,
        'Do not edit code, tests, oracle.json, or checks.lock.',
        '',
        '### Recent rounds',
        body || '(empty)',
    ].join('\n');
}
function parseCoachHabit(raw) {
    const text = String(raw ?? '')
        .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
        .replace(/```(?:json)?/gi, '');
    let obj;
    for (let i = 0; i < text.length; i++) {
        if (text[i] !== '{')
            continue;
        let depth = 0;
        let inStr = false;
        let esc = false;
        for (let j = i; j < text.length; j++) {
            const c = text[j];
            if (inStr) {
                if (esc) {
                    esc = false;
                    continue;
                }
                if (c === '\\') {
                    esc = true;
                    continue;
                }
                if (c === '"')
                    inStr = false;
                continue;
            }
            if (c === '"') {
                inStr = true;
                continue;
            }
            if (c === '{')
                depth += 1;
            else if (c === '}') {
                depth -= 1;
                if (depth === 0) {
                    try {
                        obj = JSON.parse(text.slice(i, j + 1));
                    }
                    catch {
                        obj = undefined;
                    }
                    break;
                }
            }
        }
        if (obj)
            break;
    }
    if (!obj)
        return { ok: false, error: 'no JSON object' };
    const rounds = Array.isArray(obj.rounds) ? obj.rounds : [];
    const confoundedOnly = rounds.length > 0 &&
        rounds.every(r => r &&
            typeof r === 'object' &&
            String(r.verdict || '').toLowerCase() === 'confounded');
    if (obj.habit === 'NO_ENTRY' || obj.habit === null) {
        return { ok: true, habit: null };
    }
    if (confoundedOnly)
        return { ok: false, error: 'habit rests only on confounded rounds' };
    const h = obj.habit;
    if (!h || typeof h !== 'object' || Array.isArray(h)) {
        return { ok: false, error: 'habit missing' };
    }
    const habit = String(h.habit ?? '').trim();
    const cue = String(h.cue ?? '').trim();
    const confidence = String(h.confidence ?? 'medium').trim();
    const evidence = Array.isArray(h.evidence)
        ? h.evidence.map(String)
        : [];
    if (!habit || !cue)
        return { ok: false, error: 'cue and habit required' };
    if (habit.length > exports.HABIT_MAX_CHARS)
        return { ok: false, error: 'habit too long' };
    const lower = `${cue} ${habit}`.toLowerCase();
    const banned = harnessRevision_1.FORBIDDEN_SNIPPETS.find(s => lower.includes(s));
    if (banned)
        return { ok: false, error: `forbidden text (${banned})` };
    return {
        ok: true,
        habit: { cue, habit, evidence, confidence },
    };
}
function habitIsDuplicate(file, cue, habit) {
    const cueKey = cue.trim().toLowerCase();
    const habitKey = habit.trim().toLowerCase();
    return file.habits.some(h => (h.status === 'probation' || h.status === 'kept') &&
        h.cue.trim().toLowerCase() === cueKey &&
        h.habit.trim().toLowerCase() === habitKey);
}
function addHabitOnProbation(file, draft, opts) {
    if (habitIsDuplicate(file, draft.cue, draft.habit)) {
        return { error: 'duplicate habit' };
    }
    const id = `h${file.habits.length + 1}-${Date.now().toString(36)}`;
    const next = {
        ...draft,
        id,
        status: 'probation',
        featureKey: opts.featureKey,
        baselineUndoRate: opts.baselineUndoRate,
        featuresSeen: 0,
        at: opts.at || new Date().toISOString(),
    };
    const habits = [...file.habits, next];
    const active = habits.filter(h => h.status === 'probation' || h.status === 'kept');
    if (active.length > exports.MAX_ACTIVE_HABITS) {
        const drop = active.find(h => h.status === 'probation' && h.id !== next.id) || active[0];
        return {
            ...file,
            habits: habits.map(h => h.id === drop.id ? { ...h, status: 'removed' } : h),
        };
    }
    return { ...file, habits };
}
async function readHabitsFile(workspaceRoot) {
    if (!workspaceRoot)
        return emptyHabitsFile();
    try {
        const text = await fs.readFile(path.join(workspaceRoot, exports.HABITS_REL), 'utf8');
        return parseHabitsFile(text);
    }
    catch {
        return emptyHabitsFile();
    }
}
async function writeHabitsAndSkill(workspaceRoot, file) {
    if (!workspaceRoot)
        return;
    const habitsPath = path.join(workspaceRoot, exports.HABITS_REL);
    const skillPath = path.join(workspaceRoot, exports.HOW_TO_WORK_REL);
    await (0, paths_1.ensureDir)(path.dirname(habitsPath));
    await (0, paths_1.ensureDir)(path.dirname(skillPath));
    await fs.writeFile(habitsPath, JSON.stringify(file, null, 2), 'utf8');
    await fs.writeFile(skillPath, renderHowToWork(file.habits), 'utf8');
}
/** Apply coach JSON: validate habit, advance probation, persist habits + SKILL.md. */
async function applyCoachReply(workspaceRoot, raw, rounds, lock) {
    const featureKey = lock ? featureKeyFromLock(lock) : `feature@${Date.now()}`;
    let file = await readHabitsFile(workspaceRoot);
    // Advance existing probation habits for this feature before adding a new one.
    file = advanceHabitProbation(file, rounds, featureKey);
    const parsed = parseCoachHabit(raw);
    const baseline = undoRate(rounds);
    if (!parsed.ok) {
        await writeHabitsAndSkill(workspaceRoot, file);
        return { summary: `Coach JSON invalid: ${parsed.error}`, file };
    }
    if (parsed.habit) {
        const added = addHabitOnProbation(file, parsed.habit, {
            featureKey,
            baselineUndoRate: baseline,
        });
        if ('error' in added) {
            await writeHabitsAndSkill(workspaceRoot, file);
            return { summary: `Habit rejected: ${added.error}`, file };
        }
        file = added;
    }
    await writeHabitsAndSkill(workspaceRoot, file);
    const active = file.habits.filter(h => h.status === 'probation' || h.status === 'kept');
    const summary = parsed.habit
        ? `Added habit on probation (${active.length} active).`
        : `No habit entry (${active.length} active).`;
    return { summary, file };
}
function renderHowToWork(habits) {
    const active = habits
        .filter(h => h.status === 'probation' || h.status === 'kept')
        .slice(0, exports.MAX_ACTIVE_HABITS);
    const lines = [
        '---',
        'name: how-to-work',
        'description: Habits kept from the experiment loop.',
        '---',
        '',
        '## How to work',
        '',
    ];
    if (!active.length) {
        lines.push('_No habits kept yet._', '');
    }
    else {
        for (const h of active) {
            lines.push(`- (${h.status}) When ${h.cue}: ${h.habit}`);
        }
        lines.push('');
    }
    return lines.join('\n');
}
function advanceHabitProbation(file, rounds, featureKey) {
    const rate = undoRate(rounds);
    const habits = file.habits.map(h => {
        if (h.status !== 'probation')
            return h;
        const next = { ...h, featuresSeen: h.featuresSeen + 1 };
        if (next.featuresSeen < exports.HABIT_PROBATION_FEATURES)
            return next;
        if (rate < h.baselineUndoRate) {
            return { ...next, status: 'kept' };
        }
        return { ...next, status: 'removed' };
    });
    return {
        ...file,
        habits,
        coachedFeatures: [...new Set([...file.coachedFeatures, featureKey])].slice(-40),
    };
}
function experimentSystemHint() {
    return [
        '### Experiment loop (active)',
        `Score is locked via ${exports.CHECKS_LOCK_REL}. Do not edit locked check paths, ${exports.ORACLE_JSON_REL}, or the lock file.`,
        `Call skill \`how-to-work\` before the first write so habits from prior features apply.`,
        'One coherent attempt per round; the harness reverts the turn when the oracle is red.',
    ].join('\n');
}
async function readChecksLock(workspaceRoot) {
    if (!workspaceRoot)
        return undefined;
    try {
        const text = await fs.readFile(path.join(workspaceRoot, exports.CHECKS_LOCK_REL), 'utf8');
        return parseChecksLock(text);
    }
    catch {
        return undefined;
    }
}
async function experimentActive(workspaceRoot) {
    const lock = await readChecksLock(workspaceRoot);
    return !!lock;
}
async function appendRoundResult(workspaceRoot, result) {
    if (!workspaceRoot)
        return;
    const file = path.join(workspaceRoot, exports.RESULTS_JSONL_REL);
    await (0, paths_1.ensureDir)(path.dirname(file));
    await fs.appendFile(file, formatRoundResultLine(result) + '\n', 'utf8');
}
async function readRoundResults(workspaceRoot) {
    if (!workspaceRoot)
        return [];
    try {
        const text = await fs.readFile(path.join(workspaceRoot, exports.RESULTS_JSONL_REL), 'utf8');
        return parseRoundResults(text);
    }
    catch {
        return [];
    }
}
//# sourceMappingURL=experimentLoop.js.map