"use strict";
/**
 * Runs an orchestrator plan with the agent loop: one isolated sub-run per item,
 * accepted by the project oracle.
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
exports.runOrchestrated = runOrchestrated;
const path = __importStar(require("path"));
const agentLoop_1 = require("./agentLoop");
const oracle_1 = require("./oracle");
const nudges_1 = require("./nudges");
const orchestrator_1 = require("./orchestrator");
const modelProfile_1 = require("./modelProfile");
function conventionsPath(root) {
    const docs = oracle_1.nodeOracleFs.list(path.join(root, 'docs'));
    const name = docs.find(n => /^0+[-_ ]?conven/i.test(n) || /^conven[çc][õo]es\.md$/i.test(n) || /^conventions\.md$/i.test(n));
    return name ? `docs/${name}` : undefined;
}
/** Build the plan for this request, or undefined when a single run fits better. */
async function buildPlan(opts, root, forced, hasOracle) {
    const cards = (0, orchestrator_1.orderCards)((0, orchestrator_1.selectCards)(opts.task, (0, orchestrator_1.findCards)(root, oracle_1.nodeOracleFs)));
    if (cards.length >= 2 || (forced && cards.length >= 1)) {
        const fresh = (0, orchestrator_1.planFromCards)(opts.task, cards, hasOracle);
        return (0, orchestrator_1.resumablePlan)((0, orchestrator_1.loadPlan)(root), fresh) ?? fresh;
    }
    if (!(0, orchestrator_1.wantsNewApp)(opts.task) && !forced)
        return undefined;
    opts.onStatus?.('Planning steps…');
    const reply = await (0, agentLoop_1.runAgentWithTools)({
        ...opts,
        task: (0, orchestrator_1.PLANNING_PROMPT)(opts.task),
        humanInLoop: false,
        history: [],
        isolated: true,
        planMode: true,
        basePhase: 'explore',
        depth: 1,
        maxSteps: 10,
        hardCap: 14,
    });
    const items = (0, orchestrator_1.parsePlanJson)(reply);
    if (!items || items.length < 2)
        return undefined;
    return (0, orchestrator_1.planFromItems)(opts.task, items.slice(0, 8), hasOracle);
}
/**
 * Orchestrated run. Returns undefined when the request is not a multi-item job
 * (the caller then runs the normal single loop).
 */
async function runOrchestrated(opts, o = {}) {
    const root = opts.workspaceRoot;
    if (!root)
        return undefined;
    const forced = o.forced === true;
    const profile = opts.modelProfile ??
        (0, modelProfile_1.resolveProfileForRun)(opts.serverId || 'default', opts.model, opts.sampling);
    opts.modelProfile = profile;
    const cards = (0, orchestrator_1.orderCards)((0, orchestrator_1.selectCards)(opts.task, (0, orchestrator_1.findCards)(root, oracle_1.nodeOracleFs)));
    // Cards: auto when the task names them and ≥2 exist; slash forces even a single card.
    // New-app multi-item planning still goes through buildPlan (forced or wantsNewApp).
    const cardJob = (0, orchestrator_1.shouldOrchestrateCards)(opts.task, cards.length, forced, profile.orchestrator.autoMinCards);
    if (!cardJob && !forced && !(0, orchestrator_1.wantsNewApp)(opts.task))
        return undefined;
    let oracleCfg = (0, oracle_1.detectOracle)(root, oracle_1.nodeOracleFs);
    const plan = await buildPlan(opts, root, forced || cardJob, !!oracleCfg);
    if (!plan)
        return undefined;
    const conventions = conventionsPath(root);
    const planTaskId = `plan-${plan.createdAt}`;
    const total = plan.items.length;
    const publish = (p) => {
        const done = p.items.filter(i => i.status === 'done').length;
        const current = p.items.find(i => i.status === 'running');
        const label = current
            ? `${done + 1} of ${p.items.length} — ${current.title}`
            : done === p.items.length
                ? `Done — ${done} of ${p.items.length}`
                : `${done} of ${p.items.length} complete`;
        opts.onTaskUpdate?.({
            id: planTaskId,
            name: label,
            status: p.items.every(i => i.status === 'done')
                ? 'completed'
                : p.items.some(i => i.status === 'blocked')
                    ? 'failed'
                    : 'running',
            subtasks: p.items.map(i => ({
                id: i.id,
                name: i.title,
                status: i.status === 'done' ? 'completed' : i.status === 'blocked' ? 'failed' : i.status === 'running' ? 'running' : 'pending',
            })),
        });
    };
    publish(plan);
    opts.onStatus?.(`Working through ${total} parts…`);
    opts.onActivity?.({
        kind: 'thinking',
        label: `Working through ${total} parts…`,
    });
    const verify = async () => {
        if (!oracleCfg) {
            oracleCfg = (0, oracle_1.detectOracle)(root, oracle_1.nodeOracleFs);
        }
        if (!oracleCfg)
            return { ok: true, text: '' };
        const result = await (0, oracle_1.runOracle)(oracleCfg, async (command) => {
            const r = await opts.bridge.execute({
                id: `oracle-${Date.now()}`,
                name: 'shell',
                arguments: { command },
                abortSignal: opts.abortSignal,
            });
            return r.success ? r.output : `exit 1\n${r.error ?? 'oracle command failed'}`;
        });
        return { ok: result.ok, text: (0, agentLoop_1.oracleNote)(result, 'item check') };
    };
    await (0, orchestrator_1.runPlan)(plan, {
        cancelled: opts.cancelled,
        save: p => (0, orchestrator_1.savePlan)(root, p),
        onUpdate: publish,
        maxAttempts: profile.orchestrator.maxItemAttempts,
        runItem: async (item, p) => {
            const idx = p.items.indexOf(item) + 1;
            const card = item.source ? oracle_1.nodeOracleFs.readText(path.join(root, item.source)) : undefined;
            const progress = `${idx} of ${total}`;
            const retry = item.attempts > 1 ? ' — retrying' : '';
            // Live status only — no "Plan:/attempt/sub-run" jargon in the stream.
            opts.onStatus?.(`Working on ${item.title} (${progress})${retry}…`);
            opts.onActivity?.({
                kind: 'thinking',
                label: `Working on ${item.title} (${progress})${retry}…`,
            });
            const runStats = { effectful: 0 };
            const reply = await (0, agentLoop_1.runAgentWithTools)({
                ...opts,
                runStats,
                task: (0, orchestrator_1.itemPrompt)(p, item, {
                    cardContent: card,
                    conventionsPath: conventions,
                    oracleCommands: oracleCfg?.commands,
                }),
                history: [],
                isolated: true,
                basePhase: 'implement',
                humanInLoop: false,
                maxSteps: profile.orchestrator.itemMaxSteps,
                hardCap: profile.orchestrator.itemHardCap,
                modelProfile: profile,
            });
            const blocked = (0, nudges_1.parseBlockedClaim)(reply);
            if (blocked)
                return { ok: false, reply, blocked };
            if (runStats.effectful === 0) {
                return { ok: false, reply, error: orchestrator_1.NO_EFFECT_ITEM_ERROR };
            }
            const check = await verify();
            if (check.ok) {
                opts.onStatus?.(`Finished ${item.title} (${progress})…`);
                opts.onActivity?.({
                    kind: 'thinking',
                    label: `Finished ${item.title} (${progress})…`,
                });
            }
            return check.ok ? { ok: true, reply } : { ok: false, reply, error: check.text };
        },
    });
    return (0, orchestrator_1.formatPlanReport)(plan);
}
//# sourceMappingURL=orchestratorRun.js.map