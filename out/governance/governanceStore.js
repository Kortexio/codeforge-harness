"use strict";
/**
 * Persist and merge editable governance (skills / rules / policies / guardrails).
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
exports.GovernanceStore = void 0;
exports.fitInstruction = fitInstruction;
exports.buildGovernancePrompt = buildGovernancePrompt;
exports.initGovernanceStore = initGovernanceStore;
exports.getGovernanceStore = getGovernanceStore;
const vscode = __importStar(require("vscode"));
const crypto_1 = require("crypto");
const sessionContext_1 = require("../storage/sessionContext");
const builtins_1 = require("./builtins");
const STATE_KEY = 'codeforge.ai.governance.v1';
const BUILTIN_GOVERNANCE_VERSION = 7;
/** Stack-specific skills removed from the builtins: the harness ships no language playbooks. */
const REMOVED_SKILL_IDS = new Set(['skill.dotnet-build-fix', 'skill.dotnet-razor']);
/** Stack-specific guardrails removed from the builtins. */
const REMOVED_GUARDRAIL_IDS = new Set(['guard.one-stack-dotnet']);
/** Rules removed from the builtins — drop from saved state so they stop polluting prompts. */
const REMOVED_RULE_IDS = new Set([
    'rule.plan-before-code',
    'rule.one-file-turn',
    'rule.verify-apis',
    'rule.one-stack',
]);
/** Guardrails whose default flipped to off in v4 (plan-first conflicts with card-driven work). */
const DISABLED_IN_V4 = new Set(['guard.require-plan-before-writes', 'guard.anti-explore-loop']);
function mergeById(builtins, saved) {
    const map = new Map();
    for (const b of builtins) {
        map.set(b.id, { ...b });
    }
    for (const s of saved ?? []) {
        if (map.has(s.id)) {
            map.set(s.id, { ...map.get(s.id), ...s, builtin: true });
        }
        else {
            map.set(s.id, { ...s, builtin: s.builtin ?? false });
        }
    }
    const builtinIds = new Set(builtins.map(b => b.id));
    const customs = [...map.values()].filter(x => !builtinIds.has(x.id));
    return [...builtins.map(b => map.get(b.id)), ...customs];
}
function applyBuiltinDefaultsV2(state) {
    const builtins = (0, builtins_1.builtinGovernanceState)();
    const byId = (list) => new Map(list.map(x => [x.id, x]));
    const gBuilt = byId(builtins.guardrails);
    const pBuilt = byId(builtins.policies);
    state.rules = state.rules.filter(r => !REMOVED_RULE_IDS.has(r.id));
    for (const g of state.guardrails) {
        const b = gBuilt.get(g.id);
        if (!b)
            continue;
        if (g.id === 'guard.anti-explore-loop' ||
            g.id === 'guard.require-failing-test-before-impl') {
            g.enabled = false;
        }
        if (g.id === 'guard.require-build-after-writes') {
            g.params = { ...g.params, maxWritesWithoutBuild: 3 };
        }
        if (g.id === 'guard.block-mass-rewrite') {
            g.params = { ...g.params, maxConsecutiveFileWrites: 8 };
        }
        g.description = b.description;
        g.content = b.content;
        g.title = b.title;
    }
    for (const p of state.policies) {
        const b = pBuilt.get(p.id);
        if (!b)
            continue;
        if (p.id === 'policy.write-budget') {
            p.params = { ...p.params, maxWritesWithoutBuild: 3 };
            p.content = b.content;
        }
        if (p.id === 'policy.failed-build-discipline') {
            p.content = b.content;
        }
    }
    state.version = 3;
    return state;
}
/** v4: refresh builtin texts (saved copies override builtins in mergeById) and new defaults. */
function applyBuiltinDefaultsV4(state) {
    const builtins = (0, builtins_1.builtinGovernanceState)();
    const refresh = (list, fresh, keys) => {
        const byId = new Map(fresh.map(x => [x.id, x]));
        for (const item of list) {
            const b = byId.get(item.id);
            if (!b)
                continue;
            for (const k of keys) {
                item[k] = b[k];
            }
        }
    };
    refresh(state.skills, builtins.skills, ['title', 'description', 'content', 'triggers']);
    refresh(state.rules, builtins.rules, ['title', 'description', 'content']);
    refresh(state.policies, builtins.policies, ['title', 'description', 'content']);
    refresh(state.guardrails, builtins.guardrails, ['title', 'description', 'content', 'params']);
    state.rules = state.rules.filter(r => !REMOVED_RULE_IDS.has(r.id));
    for (const g of state.guardrails) {
        if (DISABLED_IN_V4.has(g.id))
            g.enabled = false;
    }
    state.version = 5;
    return state;
}
/** v6: stop telling the model to run the test suite when Oracle-after-writes is off. */
function applyBuiltinDefaultsV6(state) {
    const builtins = (0, builtins_1.builtinGovernanceState)();
    const refresh = (list, fresh, keys) => {
        const byId = new Map(fresh.map(x => [x.id, x]));
        for (const item of list) {
            const b = byId.get(item.id);
            if (!b)
                continue;
            for (const k of keys) {
                item[k] = b[k];
            }
        }
    };
    refresh(state.skills, builtins.skills, ['title', 'description', 'content', 'triggers']);
    refresh(state.rules, builtins.rules, ['title', 'description', 'content']);
    refresh(state.policies, builtins.policies, ['title', 'description', 'content']);
    refresh(state.guardrails, builtins.guardrails, ['title', 'description', 'content', 'params']);
    state.version = BUILTIN_GOVERNANCE_VERSION;
    return state;
}
/** Instruction blocks are never cut: whole text when it fits, otherwise the one-line description. */
function fitInstruction(title, content, description, remaining) {
    const full = `### ${title}\n${content.trim()}`;
    if (full.length <= remaining)
        return { text: full, full: true };
    const short = description?.trim() ? `### ${title}\n${description.trim()}` : '';
    if (short && short.length <= remaining)
        return { text: short, full: false };
    return undefined;
}
class GovernanceStore {
    context;
    _onDidChange = new vscode.EventEmitter();
    onDidChange = this._onDidChange.event;
    migrating = false;
    constructor(context) {
        this.context = context;
    }
    getState() {
        const builtins = (0, builtins_1.builtinGovernanceState)();
        const raw = this.context.globalState.get(STATE_KEY);
        let state = {
            version: typeof raw?.version === 'number' ? raw.version : 1,
            skills: mergeById(builtins.skills, raw?.skills).filter(s => !REMOVED_SKILL_IDS.has(s.id)),
            rules: mergeById(builtins.rules, raw?.rules).filter(r => !REMOVED_RULE_IDS.has(r.id)),
            policies: mergeById(builtins.policies, raw?.policies),
            guardrails: mergeById(builtins.guardrails, raw?.guardrails).filter(g => !REMOVED_GUARDRAIL_IDS.has(g.id)),
        };
        if ((state.version ?? 1) < BUILTIN_GOVERNANCE_VERSION) {
            if ((state.version ?? 1) < 3) {
                state = applyBuiltinDefaultsV2(state);
            }
            if ((state.version ?? 1) < 5) {
                state = applyBuiltinDefaultsV4(state);
            }
            state = applyBuiltinDefaultsV6(state);
            if (!this.migrating) {
                this.migrating = true;
                void this.save(state).finally(() => {
                    this.migrating = false;
                });
            }
        }
        return state;
    }
    async save(state) {
        await this.context.globalState.update(STATE_KEY, {
            ...state,
            version: BUILTIN_GOVERNANCE_VERSION,
        });
        this._onDidChange.fire(this.getState());
    }
    async upsert(item) {
        const state = this.getState();
        const list = listFor(state, item.kind);
        const idx = list.findIndex(x => x.id === item.id);
        const next = { ...item, updatedAt: new Date().toISOString() };
        if (idx >= 0) {
            list[idx] = next;
        }
        else {
            list.push(next);
        }
        setList(state, item.kind, list);
        await this.save(state);
    }
    async setEnabled(kind, id, enabled) {
        const state = this.getState();
        const item = listFor(state, kind).find(x => x.id === id);
        if (!item)
            return;
        item.enabled = enabled;
        item.updatedAt = new Date().toISOString();
        await this.save(state);
    }
    async remove(kind, id) {
        const state = this.getState();
        const list = listFor(state, kind);
        const item = list.find(x => x.id === id);
        if (!item || item.builtin) {
            throw new Error('Built-in items cannot be deleted (disable instead)');
        }
        setList(state, kind, list.filter(x => x.id !== id));
        await this.save(state);
    }
    async resetBuiltin(kind, id) {
        const builtins = (0, builtins_1.builtinGovernanceState)();
        const fresh = listFor(builtins, kind).find(x => x.id === id);
        if (!fresh)
            return;
        await this.upsert({ ...fresh });
    }
    createDraft(kind) {
        const id = `custom.${kind}.${(0, crypto_1.randomUUID)().slice(0, 8)}`;
        const base = {
            id,
            title: `New ${kind}`,
            description: '',
            content: '',
            enabled: true,
            builtin: false,
            updatedAt: new Date().toISOString(),
        };
        if (kind === 'skill') {
            return { ...base, kind: 'skill', triggers: [] };
        }
        if (kind === 'rule') {
            return { ...base, kind: 'rule' };
        }
        if (kind === 'policy') {
            return { ...base, kind: 'policy', params: {} };
        }
        return {
            ...base,
            kind: 'guardrail',
            gateId: id,
            params: {},
        };
    }
    buildPromptSection(task, opts) {
        return buildGovernancePrompt(this.getState(), task, opts);
    }
    runtimeConfig(overrides) {
        const state = this.getState();
        const on = (gateId) => state.guardrails.some(g => g.enabled && g.gateId === gateId);
        const guard = (gateId) => state.guardrails.find(g => g.gateId === gateId && g.enabled);
        const policyWrite = state.policies.find(p => p.id === 'policy.write-budget' && p.enabled);
        const policyFail = state.policies.find(p => p.id === 'policy.failed-build-discipline' && p.enabled);
        const maxWrites = numParam(guard('require_build_after_writes')?.params, 'maxWritesWithoutBuild') ??
            numParam(policyWrite?.params, 'maxWritesWithoutBuild') ??
            3;
        const maxConsecutive = numParam(guard('block_mass_rewrite')?.params, 'maxConsecutiveFileWrites') ?? 8;
        const blockExplore = boolParam(guard('build_fix_gate')?.params, 'blockExploreWhileBuildRed') ??
            boolParam(policyFail?.params, 'blockExploreWhileBuildRed') ??
            true;
        const maxImplWritesAfterRed = numParam(guard('require_failing_test_before_impl')?.params, 'maxImplWritesAfterRed') ?? 3;
        const weak = overrides?.weakProfile === true;
        const base = {
            buildFixGate: on('build_fix_gate'),
            requireBuildAfterWrites: on('require_build_after_writes'),
            maxWritesWithoutBuild: weak ? Math.min(maxWrites, 2) : maxWrites,
            preserveBuildErrorsOnCompact: on('preserve_build_errors_on_compact'),
            blockMassRewrite: on('block_mass_rewrite'),
            maxConsecutiveFileWrites: maxConsecutive,
            antiExploreLoop: on('anti_explore_loop'),
            blockExploreWhileBuildRed: blockExplore,
            requirePlanBeforeWrites: on('require_plan_before_writes') && weak,
            requireFailingTestBeforeImpl: on('require_failing_test_before_impl') && weak,
            maxImplWritesAfterRed,
            weakProfile: weak,
        };
        // Ignore requireFailingTestBeforeImpl overrides that would force TDD on when the gate is off.
        const { requireFailingTestBeforeImpl: _ignoredTdd, ...rest } = overrides ?? {};
        void _ignoredTdd;
        return {
            ...base,
            ...rest,
            requireFailingTestBeforeImpl: base.requireFailingTestBeforeImpl,
            weakProfile: weak || overrides?.weakProfile === true,
        };
    }
}
exports.GovernanceStore = GovernanceStore;
/**
 * Rules + relevant skills for the system prompt. Items are selected (never truncated):
 * each block goes in whole, or as its description, or not at all.
 * Guardrails are not listed — they act at tool time and speak through tool results.
 */
/** Strip “one concern at a time” wording for strong I/O contracts. */
function strongWorkflowText(text) {
    return text
        .replace(/\s*→\s*change one concern at a time[^.]*\./gi, ' → change the needed code.')
        .replace(/\s*→\s*edit one concern at a time\s*→/gi, ' → edit →')
        .replace(/\bone concern at a time\b/gi, 'the needed changes')
        .replace(/\s{2,}/g, ' ')
        .trim();
}
function buildGovernancePrompt(state, task, opts) {
    const q = task.toLowerCase();
    const budget = opts?.charBudget ?? 6000;
    const strong = opts?.contractClass === 'strong';
    const rules = state.rules.filter(r => r.enabled && !(strong && r.id === 'rule.small-diffs'));
    const forced = new Set(opts?.forceSkillIds ?? []);
    const enabledSkills = state.skills.filter(s => s.enabled);
    const matched = enabledSkills.filter(s => !forced.has(s.id) &&
        s.id !== 'skill.agent-workflow' &&
        (s.triggers.some(t => q.includes(t.toLowerCase())) ||
            s.title.toLowerCase().split(/\s+/).some(w => w.length > 3 && q.includes(w))));
    const ordered = [
        ...enabledSkills.filter(s => s.id === 'skill.agent-workflow'),
        ...enabledSkills.filter(s => forced.has(s.id) && s.id !== 'skill.agent-workflow'),
        ...matched.slice(0, 3),
    ];
    let remaining = budget;
    const ruleLines = [];
    for (const r of rules) {
        const line = `- ${r.title}: ${r.content.trim()}`;
        const alt = r.description ? `- ${r.title}: ${r.description.trim()}` : '';
        const pick = line.length <= remaining ? line : alt && alt.length <= remaining ? alt : '';
        if (!pick)
            continue;
        ruleLines.push(pick);
        remaining -= pick.length + 1;
    }
    const skillBlocks = [];
    for (const s of ordered) {
        const content = strong && s.id === 'skill.agent-workflow' ? strongWorkflowText(s.content) : s.content;
        const description = strong && s.id === 'skill.agent-workflow' && s.description
            ? strongWorkflowText(s.description)
            : s.description;
        const fit = fitInstruction(s.title, content, description, remaining);
        if (!fit)
            continue;
        skillBlocks.push(fit.text);
        remaining -= fit.text.length + 1;
    }
    const policyLines = [];
    for (const p of state.policies.filter(item => item.enabled)) {
        const line = `- ${p.title}: ${p.content.trim()}`;
        const alt = p.description ? `- ${p.title}: ${p.description.trim()}` : '';
        const pick = line.length <= remaining ? line : alt && alt.length <= remaining ? alt : '';
        if (!pick)
            continue;
        policyLines.push(pick);
        remaining -= pick.length + 1;
    }
    const parts = [];
    if (ruleLines.length)
        parts.push('## Active Rules', ...ruleLines);
    if (policyLines.length)
        parts.push('## Active Policies', ...policyLines);
    if (skillBlocks.length)
        parts.push('## Relevant Skills', ...skillBlocks);
    return parts.join('\n');
}
function listFor(state, kind) {
    switch (kind) {
        case 'skill':
            return state.skills;
        case 'rule':
            return state.rules;
        case 'policy':
            return state.policies;
        case 'guardrail':
            return state.guardrails;
    }
}
function setList(state, kind, items) {
    switch (kind) {
        case 'skill':
            state.skills = items;
            break;
        case 'rule':
            state.rules = items;
            break;
        case 'policy':
            state.policies = items;
            break;
        case 'guardrail':
            state.guardrails = items;
            break;
    }
}
function numParam(params, key) {
    const v = params?.[key];
    return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}
function boolParam(params, key) {
    const v = params?.[key];
    return typeof v === 'boolean' ? v : undefined;
}
const governanceSlots = new Map();
const governanceFallback = { value: undefined };
function initGovernanceStore(context) {
    return (0, sessionContext_1.sessionBound)(governanceSlots, governanceFallback, () => new GovernanceStore(context), true);
}
function getGovernanceStore() {
    const shared = (0, sessionContext_1.sessionBoundGet)(governanceSlots, governanceFallback.value);
    if (!shared) {
        throw new Error('GovernanceStore not initialized');
    }
    return shared;
}
//# sourceMappingURL=governanceStore.js.map