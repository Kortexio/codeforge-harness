"use strict";
/**
 * Per-model harness profile. Defaults match today's hardcoded values.
 * Compensations live here; structural correctness (oracle, leak repair, mutationGuard) does not.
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
exports.MIN_REPS_FOR_TRANSPORT_CHANGE = void 0;
exports.listModelProfileRefs = listModelProfileRefs;
exports.collectModelProfileChoices = collectModelProfileChoices;
exports.applyProfileEditorPatch = applyProfileEditorPatch;
exports.parseReasoningEffort = parseReasoningEffort;
exports.reasoningEffortLabel = reasoningEffortLabel;
exports.reasoningEffortChoices = reasoningEffortChoices;
exports.formatContextK = formatContextK;
exports.contextSizeChoices = contextSizeChoices;
exports.defaultModelProfile = defaultModelProfile;
exports.mergeModelProfile = mergeModelProfile;
exports.profileFilePath = profileFilePath;
exports.markThinkingSupported = markThinkingSupported;
exports.saveModelProfile = saveModelProfile;
exports.loadModelProfile = loadModelProfile;
exports.resolveProfileForRun = resolveProfileForRun;
exports.resolveContractClassChoice = resolveContractClassChoice;
exports.resolveContractClass = resolveContractClass;
exports.classifyCalibration = classifyCalibration;
exports.applyWeakCalibration = applyWeakCalibration;
exports.applyStrongCalibration = applyStrongCalibration;
exports.candidateArmWins = candidateArmWins;
exports.candidateToolTransport = candidateToolTransport;
exports.applyCalibrationFromStats = applyCalibrationFromStats;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const profileHysteresis_1 = require("./profileHysteresis");
const finishGate_1 = require("./finishGate");
/** Profiles already on disk under ~/.CodeForge/ai/model-profiles/. */
function listModelProfileRefs() {
    const root = (0, paths_1.modelProfilesRoot)();
    if (!fs.existsSync(root))
        return [];
    const out = [];
    for (const serverEnt of fs.readdirSync(root, { withFileTypes: true })) {
        if (!serverEnt.isDirectory())
            continue;
        const serverDir = path.join(root, serverEnt.name);
        for (const modelEnt of fs.readdirSync(serverDir, { withFileTypes: true })) {
            if (!modelEnt.isDirectory())
                continue;
            const fp = path.join(serverDir, modelEnt.name, 'profile.json');
            let serverId = serverEnt.name;
            let model = modelEnt.name;
            if (fs.existsSync(fp)) {
                try {
                    const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
                    if (typeof raw.serverId === 'string' && raw.serverId.trim())
                        serverId = raw.serverId.trim();
                    if (typeof raw.model === 'string' && raw.model.trim())
                        model = raw.model.trim();
                }
                catch {
                    /* keep dir names */
                }
            }
            out.push({ serverId, model, path: fp, exists: fs.existsSync(fp) });
        }
    }
    return out.sort((a, b) => `${a.serverId}/${a.model}`.localeCompare(`${b.serverId}/${b.model}`, undefined, {
        sensitivity: 'base',
    }));
}
/**
 * Disk profiles plus models configured on servers (so the editor can create a file on save).
 */
function collectModelProfileChoices(servers) {
    const map = new Map();
    const keyOf = (serverId, model) => `${serverId}\0${model}`;
    for (const ref of listModelProfileRefs()) {
        map.set(keyOf(ref.serverId, ref.model), ref);
    }
    for (const s of servers) {
        const serverId = String(s.id ?? '').trim();
        if (!serverId)
            continue;
        for (const m of s.models ?? []) {
            const model = String(m ?? '').trim();
            if (!model)
                continue;
            const key = keyOf(serverId, model);
            if (map.has(key))
                continue;
            const fp = profileFilePath(serverId, model);
            map.set(key, {
                serverId,
                model,
                path: fp,
                exists: fs.existsSync(fp),
            });
        }
    }
    return [...map.values()].sort((a, b) => `${a.serverId}/${a.model}`.localeCompare(`${b.serverId}/${b.model}`, undefined, {
        sensitivity: 'base',
    }));
}
function clampNumber(raw, fallback, min, max) {
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n))
        return fallback;
    return Math.min(max, Math.max(min, n));
}
/** Apply Settings → Profile form values onto a base profile (keeps unrelated knobs). */
function applyProfileEditorPatch(base, patch) {
    const next = structuredClone(base);
    const th = patch.thinking;
    if (th) {
        if (typeof th.toolRounds === 'boolean')
            next.thinking.toolRounds = th.toolRounds;
        if (typeof th.escalate === 'boolean')
            next.thinking.escalate = th.escalate;
        if (th.maxEscalationsPerTurn !== undefined) {
            next.thinking.maxEscalationsPerTurn = Math.round(clampNumber(th.maxEscalationsPerTurn, next.thinking.maxEscalationsPerTurn, 0, 32));
        }
        if (th.maxTokens !== undefined) {
            next.thinking.maxTokens = Math.round(clampNumber(th.maxTokens, next.thinking.maxTokens, 256, 65536));
        }
    }
    const samp = patch.sampling;
    const patchSlice = (target, src) => {
        if (!src)
            return;
        if (src.temperature !== undefined) {
            target.temperature = clampNumber(src.temperature, target.temperature, 0, 2);
        }
        if (src.top_p !== undefined) {
            target.top_p = clampNumber(src.top_p, target.top_p, 0, 1);
        }
        if (src.top_k !== undefined) {
            target.top_k = Math.round(clampNumber(src.top_k, target.top_k ?? 20, 0, 1000));
        }
        if (src.presence_penalty !== undefined) {
            target.presence_penalty = clampNumber(src.presence_penalty, target.presence_penalty ?? 0, -2, 2);
        }
        if (src.repeat_penalty !== undefined) {
            target.repeat_penalty = clampNumber(src.repeat_penalty, target.repeat_penalty ?? 1, 0, 2);
        }
        if (src.min_p !== undefined) {
            target.min_p = clampNumber(src.min_p, target.min_p ?? 0, 0, 1);
        }
        if (src.dry_multiplier !== undefined) {
            target.dry_multiplier = clampNumber(src.dry_multiplier, target.dry_multiplier ?? 0, 0, 5);
        }
    };
    if (samp) {
        patchSlice(next.sampling.plan, samp.plan);
        patchSlice(next.sampling.toolThinking, samp.toolThinking);
        patchSlice(next.sampling.toolReasoning, samp.toolReasoning);
        patchSlice(next.sampling.plain, samp.plain);
    }
    if (patch.completion) {
        if (patch.completion.mutatingMaxTokens !== undefined) {
            next.completion.mutatingMaxTokens = Math.round(clampNumber(patch.completion.mutatingMaxTokens, next.completion.mutatingMaxTokens, 256, 65536));
        }
        if (patch.completion.readOnlyMaxTokens !== undefined) {
            next.completion.readOnlyMaxTokens = Math.round(clampNumber(patch.completion.readOnlyMaxTokens, next.completion.readOnlyMaxTokens, 256, 65536));
        }
    }
    if (patch.toolTransport === 'native' || patch.toolTransport === 'text') {
        next.toolTransport = patch.toolTransport;
    }
    else if (patch.toolTransport === '') {
        delete next.toolTransport;
    }
    return next;
}
const REASONING_EFFORT_LABEL = {
    off: 'Off',
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    xhigh: 'Extra High',
};
const CONTEXT_PRESETS = [32768, 65536, 131072, 262144, 512000, 1048576];
function parseReasoningEffort(raw) {
    if (raw === 'off' || raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'xhigh') {
        return raw;
    }
    return undefined;
}
function reasoningEffortLabel(effort) {
    return REASONING_EFFORT_LABEL[effort ?? 'high'];
}
/** Qwen4's tokenizer only accepts off / low / high / xhigh. Everyone else gets Cursor's four. */
function reasoningEffortChoices(model) {
    if (/qwen\s*-?\s*4|qwen4/i.test(model))
        return ['off', 'low', 'high', 'xhigh'];
    return ['low', 'medium', 'high', 'xhigh'];
}
function formatContextK(tokens) {
    const k = Math.round(tokens / 1024);
    if (k >= 1024) {
        const m = k / 1024;
        return (Number.isInteger(m) ? String(m) : m.toFixed(1)) + 'M';
    }
    return `${k}K`;
}
/** Sizes for the Context submenu. `maxTokens` is the live server window when known. */
function contextSizeChoices(maxTokens) {
    const cap = maxTokens && maxTokens >= 8192 ? maxTokens : undefined;
    const values = CONTEXT_PRESETS.filter(n => !cap || n <= cap + 512);
    if (cap && !values.some(n => Math.abs(n - cap) < 2048))
        values.push(cap);
    return [...new Set(values)]
        .sort((a, b) => a - b)
        .map(tokens => ({ tokens, label: formatContextK(tokens) }));
}
function defaultModelProfile(serverId = '', model = '') {
    return {
        version: 1,
        serverId,
        model,
        sampling: {
            plan: { temperature: 0.6, top_p: 0.95 },
            toolThinking: { temperature: 0.7, top_p: 0.8, presence_penalty: 0 },
            toolReasoning: { temperature: 0.7, top_p: 0.8, presence_penalty: 0 },
            plain: { temperature: 0.2, top_p: 1 },
        },
        completion: { mutatingMaxTokens: 6144, readOnlyMaxTokens: 3072 },
        thinking: {
            toolRounds: false,
            escalate: true,
            maxEscalationsPerTurn: 6,
            maxTokens: 12288,
        },
        mutations: {
            writeMaxContentLines: 180,
            largeFileExistingLines: 60,
            enforceMassRewriteGate: true,
            similarEditMatch: true,
        },
        loop: {
            stallThreshold: 3,
            consecutiveMistakeLimit: 6,
            exploreCap: false,
        },
        finish: {
            maxDiagFinishNudges: 2,
            specSelfCheckMaxNudges: 1,
            specSelfCheckEnabled: true,
            effectfulTools: [...finishGate_1.EFFECTFUL_TOOLS],
        },
        prompt: {
            renameSearchRule: true,
            shellCmdExeHints: true,
            forcedWeakSkill: true,
        },
        weak: { maxWritesWithoutBuild: 2 },
        orchestrator: {
            autoMinCards: 2,
            itemMaxSteps: 25,
            itemHardCap: 40,
            maxItemAttempts: 2,
        },
        history: [],
    };
}
function deepMerge(base, over) {
    if (!over)
        return structuredClone(base);
    const out = structuredClone(base);
    for (const [k, v] of Object.entries(over)) {
        if (v === undefined)
            continue;
        if (v && typeof v === 'object' && !Array.isArray(v) && typeof out[k] === 'object' && out[k] && !Array.isArray(out[k])) {
            out[k] = deepMerge(out[k], v);
        }
        else {
            out[k] = v;
        }
    }
    return out;
}
function mergeModelProfile(base, over) {
    return deepMerge(base, over);
}
function profileFilePath(serverId, model) {
    return path.join((0, paths_1.modelProfileDir)(serverId, model), 'profile.json');
}
/**
 * The server returned reasoning while `thinking.supported` was still unmeasured.
 * Persist it so later rounds honor the profile's thinking cap.
 * Returns true when the profile changed.
 */
function markThinkingSupported(profile, filePath) {
    if (profile.thinking.supported !== undefined)
        return false;
    profile.thinking.supported = true;
    saveModelProfile(profile, filePath);
    return true;
}
function saveModelProfile(profile, filePath) {
    const fp = filePath ?? profileFilePath(profile.serverId, profile.model);
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, JSON.stringify(profile, null, 2), 'utf8');
}
/**
 * Load profile from disk merged over defaults. Creates the file with defaults on first load.
 */
function loadModelProfile(serverId, model, opts = {}) {
    const create = opts.createIfMissing !== false;
    const applyHyst = opts.applyHysteresis !== false;
    const fp = opts.filePath ?? profileFilePath(serverId, model);
    let profile = defaultModelProfile(serverId, model);
    if (fs.existsSync(fp)) {
        try {
            const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
            profile = mergeModelProfile(profile, { ...raw, serverId, model });
        }
        catch {
            /* keep default */
        }
    }
    else if (create) {
        saveModelProfile(profile, fp);
    }
    if (applyHyst) {
        const next = (0, profileHysteresis_1.applyOnlineHysteresis)(profile);
        if (next.changed) {
            profile = next.profile;
            saveModelProfile(profile, fp);
        }
    }
    return profile;
}
/**
 * Resolve profile for a run: disk profile, then optional server sampling override
 * (same precedence as opts.sampling over llmSamplingOptions).
 */
function resolveProfileForRun(serverId, model, serverSampling, opts) {
    const profile = loadModelProfile(serverId, model, opts);
    if (!serverSampling)
        return profile;
    const patch = { sampling: { ...profile.sampling } };
    const withServer = (slice) => {
        const out = { ...slice };
        if (typeof serverSampling.temperature === 'number')
            out.temperature = serverSampling.temperature;
        if (typeof serverSampling.top_p === 'number')
            out.top_p = serverSampling.top_p;
        if (typeof serverSampling.top_k === 'number')
            out.top_k = serverSampling.top_k;
        if (typeof serverSampling.presence_penalty === 'number') {
            out.presence_penalty = serverSampling.presence_penalty;
        }
        if (typeof serverSampling.repeat_penalty === 'number') {
            out.repeat_penalty = serverSampling.repeat_penalty;
        }
        if (typeof serverSampling.min_p === 'number')
            out.min_p = serverSampling.min_p;
        if (typeof serverSampling.dry_multiplier === 'number') {
            out.dry_multiplier = serverSampling.dry_multiplier;
        }
        return out;
    };
    patch.sampling = {
        ...profile.sampling,
        toolThinking: withServer(profile.sampling.toolThinking),
        toolReasoning: withServer(profile.sampling.toolReasoning),
        plain: withServer(profile.sampling.plain),
        plan: withServer(profile.sampling.plan),
    };
    return mergeModelProfile(profile, patch);
}
/**
 * Normalize a stored / UI value. Unknown → auto.
 * Legacy weakModelMode: on/force → weak; off/auto → auto.
 */
function resolveContractClassChoice(raw) {
    const v = String(raw ?? 'auto').toLowerCase();
    if (v === 'weak' || v === 'on' || v === 'force')
        return 'weak';
    if (v === 'strong')
        return 'strong';
    return 'auto';
}
/**
 * Effective I/O class for this profile.
 * User weak/strong wins over bench and hysteresis. Auto uses calibration when fresh.
 */
function resolveContractClass(profile) {
    const choice = resolveContractClassChoice(profile.contractClass);
    if (choice === 'weak')
        return 'weak';
    if (choice === 'strong')
        return 'strong';
    const cal = profile.calibration;
    if (!cal || cal.stale || cal.classification !== 'strong')
        return 'weak';
    if (profile.prompt.forcedWeakSkill)
        return 'weak';
    return 'strong';
}
/**
 * Classify from protocol + pass rate — not from model name.
 * Clean tool protocol → strong (drop cost knobs); otherwise keep weak defaults.
 * Strong requires a minimum pass rate and at least one native tool call when measured.
 */
function classifyCalibration(stats) {
    if (stats.totalRuns < 1)
        return 'weak';
    if (stats.passRate < 0.5)
        return 'weak';
    if (typeof stats.nativeToolCalls === 'number' && stats.nativeToolCalls <= 0)
        return 'weak';
    if (stats.badArgsRate < 0.05 && stats.lengthExits === 0)
        return 'strong';
    return 'weak';
}
/** Reset to hand-tuned weak defaults (ignore online flips from the calibrate window). */
function applyWeakCalibration(profile) {
    const def = defaultModelProfile(profile.serverId, profile.model);
    const next = structuredClone(profile);
    next.sampling = def.sampling;
    next.mutations = def.mutations;
    next.completion = def.completion;
    next.finish = { ...def.finish, specSelfCheckEnabled: true };
    next.prompt = { ...def.prompt, forcedWeakSkill: true };
    next.weak = def.weak;
    return next;
}
/** Strong-model knobs when protocol looks clean. */
function applyStrongCalibration(profile, stats) {
    const next = structuredClone(profile);
    if (stats.totalRuns < 1)
        return next;
    next.mutations.enforceMassRewriteGate = false;
    next.mutations.writeMaxContentLines = 0;
    next.prompt.forcedWeakSkill = false;
    if (stats.passRate >= 11 / 12) {
        next.finish.specSelfCheckEnabled = false;
    }
    return next;
}
/**
 * @deprecated Prefer decideCandidate from candidateGate (stratified bootstrap).
 * Kept as a thin wrapper for callers that only have aggregate pass/mean stats.
 */
function candidateArmWins(baseline, candidate) {
    if (baseline.runs < 1 || candidate.runs < 1)
        return false;
    // Aggregate-only path: require a clear pass-rate gain; mean-only ties never win.
    const passBase = baseline.passes / baseline.runs;
    const passCand = candidate.passes / candidate.runs;
    if (passCand > passBase)
        return true;
    return false;
}
/** Fewest reps per task before calibrate may measure another tool transport. */
exports.MIN_REPS_FOR_TRANSPORT_CHANGE = 3;
/**
 * Transport worth measuring against the current one, or undefined when protocol stats give no
 * reason to try. Calibrate runs the candidate and keeps it only if `candidateArmWins`.
 * One rep per task is noise (a single leaky cell can dominate the rate), so it never proposes.
 */
function candidateToolTransport(input) {
    if (input.reps < exports.MIN_REPS_FOR_TRANSPORT_CHANGE)
        return undefined;
    let proposed;
    if (input.badArgsRate >= 0.1 || input.refusalRate >= 0.1)
        proposed = 'text';
    else if (input.classification === 'strong' && input.badArgsRate < 0.05)
        proposed = 'native';
    return proposed && proposed !== input.current ? proposed : undefined;
}
/** Classify then apply weak or strong knobs. */
function applyCalibrationFromStats(profile, stats) {
    const classification = classifyCalibration(stats);
    if (classification === 'strong') {
        return { profile: applyStrongCalibration(profile, stats), classification };
    }
    return { profile: applyWeakCalibration(profile), classification };
}
//# sourceMappingURL=modelProfile.js.map