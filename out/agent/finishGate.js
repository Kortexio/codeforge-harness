"use strict";
/**
 * Structural finish gate: exploration-only runs cannot close as "done"
 * (weak models otherwise stop at a bug list). Not intent sniffing on user text.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.RUNTIME_OBSERVE_TOOLS = exports.EFFECTFUL_TOOLS = void 0;
exports.isReadOnlyShellCommand = isReadOnlyShellCommand;
exports.resolveEffectfulTools = resolveEffectfulTools;
exports.isEffectfulTool = isEffectfulTool;
exports.shouldRefuseDiagFinish = shouldRefuseDiagFinish;
exports.shouldRefusePlanFinish = shouldRefusePlanFinish;
exports.shouldRefuseTodoFinish = shouldRefuseTodoFinish;
exports.hasOpenCompletionObligation = hasOpenCompletionObligation;
exports.shouldRefuseCompletionFinish = shouldRefuseCompletionFinish;
exports.decideSubmitAndExit = decideSubmitAndExit;
exports.shouldRequestSpecSelfCheck = shouldRequestSpecSelfCheck;
exports.isRuntimeObserveTool = isRuntimeObserveTool;
exports.isOracleBuildOrTestCommand = isOracleBuildOrTestCommand;
exports.countsAsRuntimeObserve = countsAsRuntimeObserve;
exports.shouldRequestRuntimeVerify = shouldRequestRuntimeVerify;
const actions_1 = require("../system/actions");
/** Tools that change the workspace, run mutating commands, or act on the browser UI. */
exports.EFFECTFUL_TOOLS = new Set([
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
    'browser_hover',
    'browser_key',
    'browser_mouse',
    'computer_click',
    'computer_type',
    'computer_key',
    'computer_drag',
    'computer_hotkey',
    'web_download',
]);
/** Shell/dotnet commands that only inspect — not effectful for the finish gate. */
const READ_ONLY_SHELL_RE = /^\s*(?:(?:cd|chdir|pushd|popd)\s+[^|&;]+(?:\s*&&\s*)?)*(?:dir|ls|ll|type|cat|Get-Content|Get-ChildItem|gc|gl|pwd|echo|where|which|git\s+(?:status|log|diff|show|branch|remote|rev-parse)|rg|grep|findstr|find)\b/i;
function isReadOnlyShellCommand(command) {
    const c = String(command || '').trim();
    if (!c)
        return false;
    if (/[|;&]/.test(c.replace(/&&/g, ''))) {
        // Allow only && chains of read-only parts
        const parts = c.split(/\s*&&\s*/);
        return parts.every(p => READ_ONLY_SHELL_RE.test(p.trim()) && !/[|;&]/.test(p));
    }
    return READ_ONLY_SHELL_RE.test(c);
}
/** Profile list when set, otherwise the built-in set. An empty declared list is ignored. */
function resolveEffectfulTools(declared) {
    return new Set(declared?.length ? declared : exports.EFFECTFUL_TOOLS);
}
function isEffectfulTool(name, command, declared, args) {
    if ((0, actions_1.isSystemTool)(name)) {
        return name !== 'ask_user' && name !== 'notify_user' && (0, actions_1.systemToolApproval)(name, args ?? {}).needed;
    }
    const set = declared ?? exports.EFFECTFUL_TOOLS;
    if (name === 'shell' || name === 'dotnet') {
        if (!set.has(name))
            return false;
        if (command !== undefined && isReadOnlyShellCommand(command))
            return false;
        return true;
    }
    return set.has(name);
}
/**
 * True when the harness should refuse prose finish and demand an effectful tool
 * (or blocked:) instead of accepting a diagnosis-only wrap-up.
 */
function shouldRefuseDiagFinish(input) {
    if (input.humanInLoop && !input.requireEffect)
        return false;
    if (input.planMode ||
        input.askMode ||
        input.exploreOnly ||
        input.coachMode ||
        input.statusQuestion) {
        return false;
    }
    if (input.blocked)
        return false;
    if (input.effectfulCount > 0)
        return false;
    if (input.anyToolCount < 1 && !input.requireEffect)
        return false;
    const max = input.maxDiagFinishNudges ?? 2;
    if (input.diagFinishNudges >= max)
        return false;
    return true;
}
/**
 * Refuse finish while the turn worked on a saved plan and items remain open.
 * One reminder per step (caller increments planFinishNudges); no single-refusal cap.
 * The plan is the authorization for all its items, so the next one starts without asking.
 */
function shouldRefusePlanFinish(input) {
    if (input.planMode || input.askMode || input.exploreOnly || input.coachMode || input.statusQuestion) {
        return false;
    }
    if (input.blocked || input.askedUser)
        return false;
    if (!input.planWorkThisTurn)
        return false;
    if (input.pendingItems < 1)
        return false;
    return true;
}
/**
 * Refuse finish while the checklist still has open rows after work.
 * Shared nudge counter with the plan gate so the two never stack in one step.
 * Does not look at humanInLoop: the IDE must not finish a turn that left items open.
 */
function shouldRefuseTodoFinish(input) {
    if (input.planMode || input.askMode || input.exploreOnly || input.coachMode || input.statusQuestion) {
        return false;
    }
    if (input.blocked || input.askedUser)
        return false;
    if (!input.todoWorkThisTurn)
        return false;
    if (input.pendingTodos < 1)
        return false;
    return true;
}
/**
 * True when a top-level Agent turn still has open obligation and must not
 * finish on prose (or a batch without submit_and_exit).
 * Independent of shouldRefuseDiagFinish / humanInLoop.
 */
function hasOpenCompletionObligation(input) {
    if (!input.requireCompletionTool)
        return false;
    if (input.blocked || input.askedUser)
        return false;
    if (input.submitted)
        return false;
    return (input.effectfulWriteCount > 0 ||
        input.pendingPlanItems > 0 ||
        input.pendingTodos > 0 ||
        input.verificationOutstanding);
}
/** Refuse prose finish when an open obligation remains. */
function shouldRefuseCompletionFinish(input) {
    return hasOpenCompletionObligation(input);
}
/**
 * Decide whether submit_and_exit closes the turn.
 * verified:true needs oracle green, intentional none, or no writes to verify.
 * Local browser After-state console/pageerror (Copilot/Cursor verify criteria) also blocks.
 */
function decideSubmitAndExit(input) {
    const summary = String(input.summary || '').trim() || '(no summary)';
    if (!input.verified) {
        return {
            action: 'continue',
            detail: 'verified=false — keep working until requirements are met, then call submit_and_exit with verified=true',
        };
    }
    if (!input.changedFiles) {
        if (input.refuseEmptyWrites) {
            return {
                action: 'continue',
                detail: 'verified=true but no files were written this turn — keep working until the task is done',
            };
        }
        return { action: 'done', summary };
    }
    const runtimeIssues = (input.blockingRuntimeIssues ?? []).filter(Boolean);
    if (runtimeIssues.length) {
        const listed = runtimeIssues.slice(0, 8).join('\n');
        return {
            action: 'continue',
            detail: `verified=true but the browser After-state has local app errors:\n${listed}`,
        };
    }
    if (input.oracleNone) {
        return { action: 'done', summary };
    }
    if (input.requireVerification === false) {
        return { action: 'done', summary };
    }
    if (!input.hasVerifyCommands) {
        return {
            action: 'continue',
            detail: 'files changed and no verification command is recorded — call set_verify_command first',
        };
    }
    if (!input.oracleGreen) {
        return {
            action: 'continue',
            detail: 'verified=true but build/test is not green',
        };
    }
    return { action: 'done', summary };
}
/**
 * One-shot structural reminder after production edits when a spec was read
 * or no tests were touched. Path/oracle state only — not reply-text sniffing.
 */
function shouldRequestSpecSelfCheck(input) {
    if (input.planMode ||
        input.askMode ||
        input.exploreOnly ||
        input.coachMode ||
        input.statusQuestion) {
        return false;
    }
    if (input.blocked)
        return false;
    if (input.humanInLoop)
        return false;
    if (input.specSelfCheckEnabled === false)
        return false;
    if (!input.verifiedGreen)
        return false;
    const max = input.specSelfCheckMaxNudges ?? 1;
    if (input.specCheckNudges >= max)
        return false;
    if (input.writtenSourceCount < 1)
        return false;
    // Require a read spec AND no test-file edits — avoids speculative "fixes" on scaffold/card runs
    // that never touched docs, while still catching T2-style "src only after reading docs".
    return input.readSpecCount > 0 && input.writtenTestCount === 0;
}
/** Browser observe / act tools that prove the UI was exercised. */
exports.RUNTIME_OBSERVE_TOOLS = new Set([
    'browser_navigate',
    'browser_snapshot',
    'browser_screenshot',
    'browser_click',
    'browser_type',
    'browser_hover',
    'browser_key',
    'browser_mouse',
    'browser_tabs',
]);
function isRuntimeObserveTool(name) {
    return exports.RUNTIME_OBSERVE_TOOLS.has(name);
}
/**
 * True when a shell/dotnet command is the recorded verification (does not count
 * as runtime launch/observe).
 */
function isOracleBuildOrTestCommand(command, oracleCommands) {
    const c = String(command || '').trim();
    if (!c)
        return false;
    const norm = c.replace(/\s+/g, ' ');
    if (oracleCommands?.length) {
        for (const oc of oracleCommands) {
            const o = String(oc || '').replace(/\s+/g, ' ').trim();
            if (!o)
                continue;
            // Require the full oracle command as the whole command (or with trailing args only).
            if (norm === o || norm.startsWith(`${o} `)) {
                return true;
            }
        }
    }
    return false;
}
/**
 * Whether a successful tool call counts toward runtime verification.
 * Browser observe tools always count; shell/dotnet only when not build/test.
 */
function countsAsRuntimeObserve(name, command, oracleCommands, browserToolsOn) {
    if (browserToolsOn)
        return isRuntimeObserveTool(name);
    if (isRuntimeObserveTool(name))
        return true;
    if (name === 'shell' || name === 'dotnet') {
        const cmd = String(command || '');
        if (isReadOnlyShellCommand(cmd))
            return false;
        return !isOracleBuildOrTestCommand(cmd, oracleCommands);
    }
    return false;
}
/**
 * One-shot: after source edits, refuse prose finish until the model launches/observes
 * the running app (browser or non-oracle shell). Path/tool counts only.
 */
function shouldRequestRuntimeVerify(input) {
    if (input.planMode ||
        input.askMode ||
        input.exploreOnly ||
        input.coachMode ||
        input.statusQuestion) {
        return false;
    }
    if (input.blocked)
        return false;
    if (input.humanInLoop && !input.browserToolsOn)
        return false;
    if (input.runtimeVerifyEnabled === false)
        return false;
    if (!input.verifiedGreen)
        return false;
    if (input.writtenSourceCount < 1)
        return false;
    if (input.runtimeObserveCount > 0)
        return false;
    const max = input.runtimeVerifyMaxNudges ?? 1;
    if (input.runtimeVerifyNudges >= max)
        return false;
    return true;
}
//# sourceMappingURL=finishGate.js.map