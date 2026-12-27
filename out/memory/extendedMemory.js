"use strict";
/**
 * Extended memory — durable lessons learned from tool failures (esp. shell on Windows).
 * Persists per workspace under .CodeForge/memory/lessons.json (or ~/.CodeForge/ai/memory/{hash}/).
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
exports.lessonDecayScore = lessonDecayScore;
exports.getExtendedLessons = getExtendedLessons;
exports.recordLesson = recordLesson;
exports.isRedTestFailure = isRedTestFailure;
exports.isOrdinaryRedSuite = isOrdinaryRedSuite;
exports.learnFromShellFailure = learnFromShellFailure;
exports.learnFromShellSuccess = learnFromShellSuccess;
exports.normalizeCommandSignature = normalizeCommandSignature;
exports.lessonFromFailure = lessonFromFailure;
exports.classifyShellFailure = classifyShellFailure;
exports.formatLessonsForPrompt = formatLessonsForPrompt;
exports.formatLessonItem = formatLessonItem;
exports.lessonsForText = lessonsForText;
exports.lessonsForCommand = lessonsForCommand;
exports.isShellNoiseFailure = isShellNoiseFailure;
exports.resetLessonsCacheForTests = resetLessonsCacheForTests;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const buildSignals_1 = require("../agent/buildSignals");
const paths_1 = require("../storage/paths");
const MAX_LESSONS = 40;
const SIGNATURE_STOP = new Set([
    'the',
    'and',
    'for',
    'with',
    'from',
    'this',
    'that',
    'not',
    'into',
    'your',
    'was',
    'are',
    'error',
    'failed',
    'failure',
    'command',
    'unknown',
    'path',
    'file',
]);
let cache = null;
let cacheKey;
function lessonsPath(workspaceFolder) {
    if (workspaceFolder) {
        return path.join((0, paths_1.projectMemoryDir)(workspaceFolder), 'lessons.json');
    }
    return path.join((0, paths_1.homeRoot)(), 'ai', 'memory', 'default', 'lessons.json');
}
async function load(workspaceFolder) {
    const key = workspaceFolder ? (0, paths_1.workspaceHash)(workspaceFolder) : 'default';
    if (cache && cacheKey === key)
        return cache;
    const file = lessonsPath(workspaceFolder);
    try {
        const raw = JSON.parse(await fs.readFile(file, 'utf8'));
        cache = {
            version: 1,
            workspace: raw.workspace ?? workspaceFolder,
            lessons: Array.isArray(raw.lessons) ? raw.lessons : [],
        };
    }
    catch {
        cache = {
            version: 1,
            workspace: workspaceFolder,
            lessons: [],
        };
    }
    cacheKey = key;
    return cache;
}
async function save(workspaceFolder, data) {
    const file = lessonsPath(workspaceFolder);
    await (0, paths_1.ensureDir)(path.dirname(file));
    await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
    cache = data;
    cacheKey = workspaceFolder ? (0, paths_1.workspaceHash)(workspaceFolder) : 'default';
}
const DECAY_HALF_LIFE_DAYS = 14;
const MIN_INJECT_SCORE = 0.5;
function lessonDecayScore(lesson, now = Date.now()) {
    if (lesson.inactive || lesson.hits <= 0)
        return 0;
    const last = Date.parse(lesson.lastSeen || '');
    const ageDays = Number.isFinite(last) ? Math.max(0, (now - last) / 86_400_000) : 365;
    return lesson.hits * Math.pow(0.5, ageDays / DECAY_HALF_LIFE_DAYS);
}
async function getExtendedLessons(workspaceFolder) {
    const data = await load(workspaceFolder);
    return [...data.lessons]
        .map(normalizeLessonQuality)
        .sort((a, b) => lessonDecayScore(b) - lessonDecayScore(a) || b.lastSeen.localeCompare(a.lastSeen));
}
async function recordLesson(workspaceFolder, lesson) {
    const data = await load(workspaceFolder);
    const now = new Date().toISOString();
    const idx = data.lessons.findIndex(l => l.id === lesson.id);
    let next;
    if (idx >= 0) {
        const prev = data.lessons[idx];
        next = normalizeLessonQuality({
            ...prev,
            ...lesson,
            hits: prev.hits + 1,
            lastSeen: now,
            advice: lesson.advice || prev.advice,
            pattern: lesson.pattern || prev.pattern,
            evidence: [
                ...(prev.evidence ?? []),
                ...(lesson.evidence ?? []),
            ].slice(-8),
        });
        data.lessons[idx] = next;
    }
    else {
        next = normalizeLessonQuality({
            ...lesson,
            hits: lesson.hits ?? 1,
            lastSeen: now,
        });
        data.lessons.push(next);
    }
    // Evict by decay score; the just-written lesson is protected for this save.
    const protectedId = next.id;
    data.lessons = data.lessons
        .map(normalizeLessonQuality)
        .sort((a, b) => {
        if (a.id === protectedId)
            return -1;
        if (b.id === protectedId)
            return 1;
        return lessonDecayScore(b) - lessonDecayScore(a);
    })
        .slice(0, MAX_LESSONS);
    await save(workspaceFolder, data);
    return next;
}
function normalizeLessonQuality(lesson) {
    const match = lesson.match?.trim() ?? '';
    const words = matchWords(match);
    const inactive = words.length > 0 && words.length < 2 ? true : lesson.inactive === true;
    return {
        ...lesson,
        inactive,
        cue: lesson.cue || lesson.pattern,
    };
}
function matchWords(match) {
    return match
        .toLowerCase()
        .replace(/\\[sSdDwW]|\{[^}]*\}|\[[^\]]*\]|[|().*+?^$]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2);
}
/**
 * Learn from a failed command. The lesson id comes from the error text, so the same
 * failure reinforces one record. Previously saved lessons match by their stored regex.
 */
/** Load/config failures. These stay as lessons; a red assertion suite does not. */
const INFRA_TEST_FAILURE = /no test suite found|failed to access its internal state|CACError|unknown option|cannot find module|failed to load|describe is not defined|it is not defined|expect is not defined/i;
/** Failing test runs should not produce a "do not run again" lesson. */
function isRedTestFailure(command, output) {
    const cmd = command.trim().toLowerCase();
    if (!/\b(dotnet\s+test|npm\s+test|npm\s+run\s+test|yarn\s+test|pnpm\s+test|jest\b|pytest|cargo\s+test|go\s+test|vitest)\b/.test(cmd)) {
        return false;
    }
    const blob = `${command}\n${output}`;
    return (/\bfailed\b|\bfailure\b|\berror\b|\bFAIL\b|×|✕|not passed/i.test(blob) ||
        /\b0 passed\b.*\bfailed\b/i.test(blob));
}
/** A collected suite with failing assertions — not a runner that failed to load. */
function isOrdinaryRedSuite(command, output) {
    if (!(0, buildSignals_1.isTestCommand)(command))
        return false;
    if (INFRA_TEST_FAILURE.test(output))
        return false;
    return (/Test Files\s+\d+\s+failed/i.test(output) ||
        /\bTests\s+\d+\s+failed/i.test(output) ||
        /\bFailed:\s*\d+/i.test(output) ||
        /^\s*FAIL\s+\S+/m.test(output) ||
        /\b\d+\s+failed\b/i.test(output));
}
/** Runner banner with no error line (vitest `RUN v…`). */
function isBannerOnlyFailure(command, output) {
    if (!(0, buildSignals_1.isTestCommand)(command))
        return false;
    const lines = output
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);
    if (!lines.length)
        return false;
    return lines.every(l => /^\s*RUN\s+/i.test(l) ||
        /^(exit\s+\d+|cwd:|sandbox:|\[shell\])/i.test(l) ||
        /^Duration\b/i.test(l));
}
function isInfraLesson(lesson) {
    const cmd = `${lesson.commandSignature ?? ''} ${lesson.pattern}`;
    return (0, buildSignals_1.isTestCommand)(cmd) && INFRA_TEST_FAILURE.test(`${lesson.title}\n${lesson.advice}`);
}
async function learnFromShellFailure(workspaceFolder, command, output) {
    const cmd = command.trim();
    const out = output || '';
    if (!cmd && !out.trim())
        return null;
    if (isOrdinaryRedSuite(cmd, out) || isBannerOnlyFailure(cmd, out))
        return null;
    const derived = lessonFromFailure(cmd, out);
    const known = (await load(workspaceFolder)).lessons.find(l => l.hits > 0 && (l.id === derived.id || lessonHitsText(l, `${cmd}\n${out}`)));
    const classified = known
        ? {
            ...derived,
            id: known.id,
            kind: known.kind,
            title: known.title,
            advice: known.advice,
            match: known.match || derived.match,
        }
        : derived;
    const lesson = await recordLesson(workspaceFolder, {
        ...classified,
        commandSignature: normalizeCommandSignature(cmd),
        evidence: [clipText(cmd, 160)],
        cue: classified.pattern,
    });
    const seen = lesson.hits > 1 ? ` Seen ${lesson.hits} times.` : '';
    return {
        lesson,
        isCmdNoise: isShellNoiseFailure(cmd, out),
        adviceBlock: `(lesson — ${lesson.title}: ${lesson.advice}${seen})`,
    };
}
/** Success of the same command signature removes the matching lesson. */
async function learnFromShellSuccess(workspaceFolder, command) {
    const sig = normalizeCommandSignature(command);
    if (!sig)
        return null;
    const data = await load(workspaceFolder);
    const idx = data.lessons.findIndex(l => l.commandSignature === sig || normalizeCommandSignature(l.pattern) === sig);
    if (idx < 0)
        return null;
    const found = data.lessons[idx];
    if (found && isInfraLesson(found)) {
        const kept = {
            ...found,
            inactive: true,
            hits: 0,
            resolution: clipText(`Later exited 0. Earlier: ${found.title}`, 240),
            lastSeen: new Date().toISOString(),
        };
        data.lessons[idx] = kept;
        await save(workspaceFolder, data);
        return kept;
    }
    const [removed] = data.lessons.splice(idx, 1);
    await save(workspaceFolder, data);
    return removed ?? null;
}
function normalizeCommandSignature(command) {
    return String(command ?? '')
        .replace(/%[A-Za-z_][A-Za-z0-9_]*/g, '%VAR')
        .replace(/'[^']*'/g, "'…'")
        .replace(/"[^"]*"/g, '"…"')
        .replace(/[A-Za-z]:\\[^\s]+/g, 'PATH')
        .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, 'GUID')
        .replace(/\b[0-9a-f]{7,}\b/gi, 'SHA')
        .replace(/\d+/g, 'N')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
        .slice(0, 160);
}
/** Build a lesson from the failure text. Same error signature → same id. */
function lessonFromFailure(command, output) {
    const cmd = command.trim();
    const errorLine = firstErrorLine(output) || 'command failed with no output';
    const signature = normalizeSignature(errorLine);
    const id = `shell.${slugSignature(signature)}`;
    return {
        id,
        kind: 'shell',
        title: clipText(errorLine, 80),
        pattern: clipText(cmd || errorLine, 160),
        advice: `This command failed: ${clipText(errorLine, 180)}. Do not run it again unchanged.`,
        match: matchFromError(errorLine),
    };
}
/** @deprecated Use lessonFromFailure. Kept so older callers still compile. */
function classifyShellFailure(command, output) {
    if (!command.trim() && !output.trim())
        return null;
    return lessonFromFailure(command, output);
}
function formatLessonsForPrompt(lessons, max = 8) {
    const top = lessons.filter(l => l.hits > 0 && !l.inactive).slice(0, max);
    const resolved = lessons.filter(l => l.resolution?.trim()).slice(0, 3);
    if (!top.length && !resolved.length)
        return '';
    const lines = [];
    if (top.length) {
        lines.push('### Known issues from earlier errors', ...top.map(formatLessonItem));
    }
    if (resolved.length) {
        lines.push('### Fixes that cleared an earlier failure', ...resolved.map(l => `- [${l.id}] ${l.resolution}`));
    }
    return lines.join('\n');
}
/** One lesson as a context item (no heading). */
function formatLessonItem(lesson) {
    return `- [${lesson.id}] ×${lesson.hits} ${lesson.title}: ${lesson.advice}`;
}
/** Lessons already learned whose stored pattern appears in this text. */
function lessonsForText(lessons, text, max = 4) {
    return lessons
        .filter(l => !l.inactive &&
        l.hits > 0 &&
        lessonDecayScore(l) >= MIN_INJECT_SCORE &&
        lessonHitsText(l, text))
        .slice(0, max);
}
/** Match lessons against a command about to run (preferred over task text). */
function lessonsForCommand(lessons, command, max = 4) {
    return lessonsForText(lessons, command, max);
}
/** Shell rejected the invocation itself (missing program, Unix pipe). Real program failures stay visible. */
function isShellNoiseFailure(command, output) {
    const blob = `${command}\n${output}`;
    return (/is not recognized as an internal or external command/i.test(blob) ||
        /Removed Unix pipe/i.test(blob));
}
function resetLessonsCacheForTests() {
    cache = null;
    cacheKey = undefined;
}
function lessonHitsText(lesson, text) {
    const source = lesson.match?.trim();
    if (!source || !text)
        return false;
    try {
        return new RegExp(source, 'i').test(text);
    }
    catch {
        return false;
    }
}
function firstErrorLine(output) {
    const fromBuild = (0, buildSignals_1.extractBuildErrorLines)(output, 8).find(l => !/^\s*RUN\s+/i.test(l));
    if (fromBuild)
        return fromBuild;
    const lines = output
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);
    const skip = /^(exit\s+\d+|cwd:|sandbox:|\[shell\]|RUN\s+)/i;
    const preferred = lines.find(l => !skip.test(l) &&
        /fatal:|error:|is not recognized|not recognized|exception|failed|no test suite|unknown option|CACError/i.test(l));
    return preferred || lines.find(l => !skip.test(l)) || '';
}
function normalizeSignature(line) {
    return line
        .replace(/%[A-Za-z_][A-Za-z0-9_]*/g, '%VAR')
        .replace(/'[^']*'/g, "'…'")
        .replace(/"[^"]*"/g, '"…"')
        .replace(/[A-Za-z]:\\[^\s]+/g, 'PATH')
        .replace(/\b[0-9a-f]{7,}\b/gi, 'SHA')
        .replace(/\d+/g, 'N')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
        .slice(0, 140);
}
function slugSignature(signature) {
    const words = signature
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(w => w.length > 2 && !SIGNATURE_STOP.has(w))
        .slice(0, 6);
    const base = (words.join('-') || 'failure').slice(0, 48);
    return base.replace(/-+$/g, '') || 'failure';
}
function matchFromError(errorLine) {
    const words = errorLine
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 3 && !SIGNATURE_STOP.has(w))
        .slice(0, 4);
    // Require at least two distinctive words so one-word matches like "flag" stay inactive.
    if (words.length < 2)
        return words[0] ? words[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
    return words
        .slice(0, 3)
        .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('[\\s\\S]{0,40}');
}
function clipText(text, max) {
    const t = text.replace(/\s+/g, ' ').trim();
    return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}
//# sourceMappingURL=extendedMemory.js.map