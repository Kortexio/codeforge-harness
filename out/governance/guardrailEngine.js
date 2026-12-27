"use strict";
/**
 * Guardrail guidance helpers for the agent loop (advice-only — does not ban tools).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.GuardrailSession = exports.isTestCommand = exports.isBuildOrTestCommand = exports.extractBuildErrorLines = void 0;
exports.isTestFilePath = isTestFilePath;
const governanceStore_1 = require("./governanceStore");
const projectWiki_1 = require("../memory/projectWiki");
const buildSignals_1 = require("../agent/buildSignals");
Object.defineProperty(exports, "extractBuildErrorLines", { enumerable: true, get: function () { return buildSignals_1.extractBuildErrorLines; } });
Object.defineProperty(exports, "isBuildOrTestCommand", { enumerable: true, get: function () { return buildSignals_1.isBuildOrTestCommand; } });
Object.defineProperty(exports, "isTestCommand", { enumerable: true, get: function () { return buildSignals_1.isTestCommand; } });
const BROAD_EXPLORE = new Set(['list', 'glob']);
const MUTATING_FILE = new Set(['write', 'edit', 'apply_patch', 'delete', 'rename']);
function isTestFilePath(pathArg) {
    const p = String(pathArg ?? '').replace(/\\/g, '/');
    return (/\/tests?\//i.test(p) ||
        /\.(tests?|spec)\.[^.]+$/i.test(p) ||
        /[\\/][^/]*Tests?[\\/]/i.test(p) ||
        /[\\/][^/]*Test\.[^/]+$/i.test(p));
}
function hasTaskPlan() {
    try {
        const wiki = (0, projectWiki_1.getProjectWikiStore)();
        if (!wiki.isReady())
            return false;
        const doc = wiki.getDocument('task-plan');
        if (doc && doc.content.trim().length >= 40)
            return true;
        const facts = wiki.currentFacts();
        return facts.some(f => f.key === 'plan.ready' &&
            /^(true|yes|1|ready)$/i.test(String(f.value).trim()));
    }
    catch {
        return false;
    }
}
class GuardrailSession {
    cfg;
    buildRed = false;
    lastBuildErrors = [];
    writesSinceBuild = 0;
    consecutiveFileWrites = 0;
    lastWritePath = null;
    testRedSeen = false;
    implWritesAfterRed = 0;
    /** Last build/test command exited 0 and no write happened since. */
    greenAfterWrites = false;
    mutatingWriteSeen = false;
    constructor(cfg) {
        this.cfg = cfg;
    }
    refreshConfig() {
        const weak = this.cfg.weakProfile;
        const next = (0, governanceStore_1.getGovernanceStore)().runtimeConfig({ weakProfile: weak });
        this.cfg = { ...next, weakProfile: weak };
    }
    /** True when write-first nudges should wait (plan / TDD still pending). */
    shouldDeferAntiExplore(planMode = false) {
        if (planMode)
            return true;
        if (this.cfg.requirePlanBeforeWrites && !hasTaskPlan())
            return true;
        if (this.cfg.requireFailingTestBeforeImpl && !this.testRedSeen)
            return true;
        return false;
    }
    onShellResult(command, success, output) {
        if ((0, buildSignals_1.isTestCommand)(command)) {
            if (!success) {
                this.testRedSeen = true;
                this.implWritesAfterRed = 0;
            }
            else if (this.testRedSeen) {
                this.testRedSeen = false;
                this.implWritesAfterRed = 0;
            }
        }
        if (!(0, buildSignals_1.isBuildOrTestCommand)(command)) {
            return null;
        }
        if (success) {
            this.buildRed = false;
            this.lastBuildErrors = [];
            this.writesSinceBuild = 0;
            this.consecutiveFileWrites = 0;
            // Only a test command (or markVerifiedGreen from a full oracle) counts as finish-ready.
            if ((0, buildSignals_1.isTestCommand)(command)) {
                this.greenAfterWrites = true;
            }
            return null;
        }
        this.greenAfterWrites = false;
        this.buildRed = true;
        this.lastBuildErrors = (0, buildSignals_1.extractBuildErrorLines)(output);
        if (!this.cfg.buildFixGate) {
            return null;
        }
        return this.lastBuildErrors.length ? this.lastBuildErrors.join('\n') : 'build/test failed';
    }
    onSuccessfulWrite(path) {
        const p = String(path ?? '');
        this.writesSinceBuild += 1;
        this.greenAfterWrites = false;
        if (this.lastWritePath && this.lastWritePath !== p) {
            this.consecutiveFileWrites += 1;
        }
        else if (!this.lastWritePath) {
            this.consecutiveFileWrites = 1;
        }
        this.lastWritePath = p || this.lastWritePath;
        if (this.cfg.requireFailingTestBeforeImpl && this.testRedSeen && !isTestFilePath(p)) {
            this.implWritesAfterRed += 1;
        }
    }
    /**
     * Advice-only: never rejects a tool. Call before/after execution and append to tool output or nudges.
     */
    adviceFor(tool, args) {
        this.refreshConfig();
        const tips = [];
        if (!this.cfg.weakProfile &&
            this.cfg.buildFixGate &&
            this.cfg.blockExploreWhileBuildRed &&
            this.buildRed &&
            BROAD_EXPLORE.has(tool)) {
            tips.push(`Build is red: ${this.lastBuildErrors.slice(0, 4).join(' | ') || 'see the last build output'}`);
        }
        if (MUTATING_FILE.has(tool)) {
            if (this.cfg.requirePlanBeforeWrites && !this.mutatingWriteSeen && !hasTaskPlan()) {
                tips.push('No wiki task-plan yet. Consider wiki_write id=task-plan with checklist + Definition of Done (especially under weak harness).');
            }
            if (tool === 'write' || tool === 'delete' || tool === 'rename') {
                const pathArg = tool === 'rename' ? args.to ?? args.path : args.path;
                if (this.cfg.requireFailingTestBeforeImpl && !isTestFilePath(pathArg)) {
                    if (!this.testRedSeen) {
                        tips.push('TDD gate is on: prefer a failing test (then run tests) before more production writes. Test files are fine anytime.');
                    }
                    else if (this.implWritesAfterRed >= this.cfg.maxImplWritesAfterRed) {
                        tips.push(`${this.implWritesAfterRed} production writes since the last red test — re-run tests before continuing.`);
                    }
                }
            }
        }
        // Build-after-writes and mass-rewrite are enforced by the oracle and the large-file gate, not by text.
        if (!tips.length)
            return null;
        return tips.map(t => `(note: ${t})`).join('\n');
    }
    /** @deprecated Always null — tools are no longer hard-blocked by guardrails. */
    blockReason(_tool, _args) {
        return null;
    }
    /** A test command (or full oracle) exited 0 after the last write — not build-only. */
    hasVerifiedGreen() {
        return this.greenAfterWrites && !this.buildRed && this.writesSinceBuild === 0;
    }
    /** Mark verified after a full oracle pass (may include build-only oracles). */
    markVerifiedGreen() {
        this.greenAfterWrites = true;
        this.buildRed = false;
        this.writesSinceBuild = 0;
        this.consecutiveFileWrites = 0;
    }
    markMutatingWriteAllowed() {
        this.mutatingWriteSeen = true;
    }
    compactStickyExtra() {
        if (!this.cfg.preserveBuildErrorsOnCompact || !this.buildRed) {
            return '';
        }
        return [
            '### Build still red (errors kept across compact)',
            ...this.lastBuildErrors.slice(0, 15).map(e => `· ${e}`),
        ].join('\n');
    }
    antiExploreEnabled(planMode = false) {
        if (!this.cfg.antiExploreLoop)
            return false;
        if (this.shouldDeferAntiExplore(planMode))
            return false;
        return true;
    }
}
exports.GuardrailSession = GuardrailSession;
//# sourceMappingURL=guardrailEngine.js.map