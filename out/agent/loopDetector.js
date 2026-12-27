"use strict";
/**
 * Detects tool-loop stalls from identical call+result streaks (and related counters).
 * Pure — no vscode.
 *
 * No explore-step soft/hard caps: like Cursor/Claude Code, reads are unlimited within the
 * turn step budget. Stall = identical repeats, the same failure line in a row, or browser UI unchanged.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.EFFECTFUL_TOOL_NAMES = exports.EXPLORE_TOOL_NAMES = void 0;
exports.isExploreToolName = isExploreToolName;
exports.isEffectfulToolName = isEffectfulToolName;
exports.failureSignature = failureSignature;
exports.hashResult = hashResult;
exports.resolveStallThreshold = resolveStallThreshold;
exports.resolveConsecutiveMistakeLimit = resolveConsecutiveMistakeLimit;
exports.createLoopDetector = createLoopDetector;
exports.shouldRecoverIdenticalStall = shouldRecoverIdenticalStall;
exports.isNoEffectRound = isNoEffectRound;
exports.shouldStopNoEffect = shouldStopNoEffect;
exports.shouldRecoverNoEffect = shouldRecoverNoEffect;
exports.shouldStopNoEffectAfterRecovery = shouldStopNoEffectAfterRecovery;
exports.dropExploreTools = dropExploreTools;
const buildSignals_1 = require("./buildSignals");
exports.EXPLORE_TOOL_NAMES = [
    'read',
    'list',
    'search',
    'retrieve',
    'symbols',
    'definition',
    'references',
];
function isExploreToolName(name) {
    return exports.EXPLORE_TOOL_NAMES.includes(name);
}
/**
 * Tools that count as real progress for write/oracle gates elsewhere.
 * skill / update_status / await_shell alone must NOT reset progress streaks.
 */
exports.EFFECTFUL_TOOL_NAMES = [
    'edit',
    'write',
    'apply_patch',
    'delete',
    'rename',
    'shell',
    'dotnet',
    'browser_navigate',
    'browser_click',
    'browser_type',
    'browser_key',
    'browser_mouse',
    'browser_snapshot',
    'browser_screenshot',
];
function isEffectfulToolName(name) {
    return exports.EFFECTFUL_TOOL_NAMES.includes(name);
}
/** First error line of a failed tool result with paths, times and standalone numbers masked. */
function failureSignature(output) {
    const text = String(output ?? '');
    const line = (0, buildSignals_1.extractBuildErrorLines)(text, 1)[0] ??
        text
            .split(/\r?\n/)
            .map(l => l.trim())
            .find(Boolean);
    if (!line)
        return undefined;
    const key = line
        .replace(/[A-Za-z]:[\\/][^\s:'"()]+/g, '<path>')
        .replace(/(?:\.{1,2}[\\/])?(?:[\w.-]+[\\/])+[\w.-]+/g, '<path>')
        .replace(/\b\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?\b/g, '<time>')
        .replace(/\b\d+(?:\.\d+)?\b/g, '<n>')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
        .slice(0, 200);
    return key ? { key, line: line.slice(0, 200) } : undefined;
}
/** Simple stable hash of tool result text (for identity, not security). */
function hashResult(text) {
    let h = 2166136261;
    const s = String(text ?? '');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
}
/** Soft identical / closed-explore streak before one recovery. Floor 2. */
function resolveStallThreshold(n) {
    return Math.max(2, Math.floor(n ?? 3));
}
/** Hard ceiling before stuck-wrap. At least the soft stall threshold. */
function resolveConsecutiveMistakeLimit(n, stallThreshold) {
    const soft = resolveStallThreshold(stallThreshold);
    return Math.max(soft, Math.floor(n ?? 6));
}
function createLoopDetector(opts) {
    const stallThreshold = resolveStallThreshold(opts?.stallThreshold);
    const mistakeLimit = resolveConsecutiveMistakeLimit(opts?.consecutiveMistakeLimit, stallThreshold);
    const failureThreshold = mistakeLimit;
    let currentStep = 1;
    let consecutiveIdenticalSteps = 0;
    let unchangedStreak = 0;
    let failureKey = '';
    let failureLine = '';
    let failureStreak = 0;
    /** fingerprint\0resultHash → step number when first seen */
    const firstSeen = new Map();
    let stepCalls = [];
    return {
        recordCall(fingerprint, resultHash) {
            const key = `${fingerprint}\0${resultHash}`;
            const prior = firstSeen.get(key);
            if (prior !== undefined) {
                stepCalls.push({ isRepeat: true });
                return { note: `(identical call and result to step ${prior})` };
            }
            firstSeen.set(key, currentStep);
            stepCalls.push({ isRepeat: false });
            return {};
        },
        recordFailure(output) {
            const sig = failureSignature(output);
            if (!sig)
                return;
            if (sig.key === failureKey) {
                failureStreak += 1;
            }
            else {
                failureKey = sig.key;
                failureStreak = 1;
            }
            failureLine = sig.line;
        },
        recordSuccessfulWrite() {
            failureKey = '';
            failureLine = '';
            failureStreak = 0;
        },
        endStep() {
            if (stepCalls.length > 0 && stepCalls.every(c => c.isRepeat)) {
                consecutiveIdenticalSteps += 1;
            }
            else {
                consecutiveIdenticalSteps = 0;
            }
            stepCalls = [];
            currentStep += 1;
        },
        shouldStop() {
            return (consecutiveIdenticalSteps >= mistakeLimit ||
                failureStreak >= failureThreshold ||
                unchangedStreak >= 3);
        },
        cause() {
            if (consecutiveIdenticalSteps >= mistakeLimit) {
                return `identical tool calls and results for ${mistakeLimit} consecutive steps`;
            }
            if (failureStreak >= failureThreshold) {
                return `the same failure ${failureStreak} times in a row with no successful edit in between: ${failureLine}`;
            }
            if (unchangedStreak >= 3) {
                return 'browser UI UNCHANGED for 3 consecutive actions';
            }
            return 'tools stuck without progress';
        },
        setUnchangedStreak(n) {
            unchangedStreak = Math.max(0, n);
        },
        getUnchangedStreak() {
            return unchangedStreak;
        },
        getConsecutiveIdenticalSteps() {
            return consecutiveIdenticalSteps;
        },
        stallKind() {
            if (consecutiveIdenticalSteps >= mistakeLimit)
                return 'identical';
            if (failureStreak >= failureThreshold)
                return 'failure';
            if (unchangedStreak >= 3)
                return 'unchanged';
            return null;
        },
        resetIdenticalStreak() {
            consecutiveIdenticalSteps = 0;
            stepCalls = [];
        },
    };
}
/** Soft identical streak reached (recovery), before the hard mistake limit. */
function shouldRecoverIdenticalStall(input) {
    return (input.identicalSteps >= input.stallThreshold &&
        input.identicalSteps < input.mistakeLimit);
}
function isClosedExploreAction(label) {
    if (label.includes('advised (already-in-context)') ||
        label.includes('advised (path-repeat)') ||
        label.includes('advised (query-repeat)')) {
        return true;
    }
    const name = label.split(/\s+/)[0] ?? '';
    return (isExploreToolName(name) &&
        (label.includes('blocked (') || label.includes('advised (')));
}
function isThinkAction(label) {
    return label === 'think' || /^think\b/.test(label);
}
/**
 * A model round that made no progress: no tools, only think, already-refused
 * explore, or browser actions whose page did not change.
 */
function isNoEffectRound(input) {
    if (input.toolNames.length === 0)
        return true;
    if (input.toolNames.every(name => name === 'think'))
        return true;
    if (input.closedExploreOnly)
        return true;
    const labels = input.actionLabels ?? [];
    if (labels.length > 0 &&
        labels.every(label => isThinkAction(label) || isClosedExploreAction(label))) {
        return true;
    }
    const onlyBrowserOrThink = input.toolNames.every(name => name === 'think' || name.startsWith('browser_'));
    if (onlyBrowserOrThink && input.hadUiUnchanged && !input.hadUiChange)
        return true;
    return false;
}
/** Two no-effect rounds in a row: end the turn (Ask/Explore/Plan, or after recovery failed). */
function shouldStopNoEffect(noEffectRounds) {
    return noEffectRounds >= 2;
}
/**
 * Agent implement: first no-effect streak keeps tools on (explore dropped) instead of wrapping.
 */
function shouldRecoverNoEffect(input) {
    return !input.recovered && input.noEffectRounds >= 2;
}
/** After that recovery, one more no-effect round wraps stuck. */
function shouldStopNoEffectAfterRecovery(input) {
    return input.recovered && input.noEffectRounds >= 1;
}
/** Copy of the active set with read/list/search/… removed so the next round can only mutate. */
function dropExploreTools(names) {
    const next = new Set(names);
    for (const n of exports.EXPLORE_TOOL_NAMES)
        next.delete(n);
    return next;
}
//# sourceMappingURL=loopDetector.js.map