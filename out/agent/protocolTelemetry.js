"use strict";
/**
 * Protocol telemetry aggregator + per-model rollup persistence.
 * Only consumes kind==='protocol' events from the agent loop (structural).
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
exports.ROLLUP_WINDOW = exports.modelSafeName = exports.PROTOCOL_COUNTER_KEYS = void 0;
exports.emptyProtocolCounters = emptyProtocolCounters;
exports.createProtocolAggregator = createProtocolAggregator;
exports.exploreThrashRate = exploreThrashRate;
exports.flushRunTelemetry = flushRunTelemetry;
exports.readRollup = readRollup;
exports.loadModelRollup = loadModelRollup;
exports.truncatedToolJsonRate = truncatedToolJsonRate;
exports.leakedParamRate = leakedParamRate;
exports.lengthExitRate = lengthExitRate;
exports.runsForConfig = runsForConfig;
exports.runsForSource = runsForSource;
exports.unrepairedLeakRate = unrepairedLeakRate;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
Object.defineProperty(exports, "modelSafeName", { enumerable: true, get: function () { return paths_1.modelSafeName; } });
exports.PROTOCOL_COUNTER_KEYS = [
    'nativeToolCalls',
    'contentToolCalls',
    'badArgs',
    'unknownTools',
    'lengthExits',
    'emptyReplies',
    /** Rounds whose response carried separate reasoning (`reasoning_content` / `<think>`). */
    'reasoningRounds',
    /** Rounds where thinking was escalated after a structural stumble. */
    'escalatedRounds',
    /** Calls to the no-side-effect `think` tool. */
    'thinkToolCalls',
    /** Successful retrieve/search/list/read tools (explore surface). */
    'exploreCalls',
    /** Identical retrieve/search query refused as already explored. */
    'exploreQueryRepeats',
    /** Weak explore-cap escalate or refuse events. */
    'exploreCapHits',
    'systemChars',
    'toolsChars',
];
const SAMPLE_CAP = 20;
const ROLLUP_WINDOW = 50;
exports.ROLLUP_WINDOW = ROLLUP_WINDOW;
function emptyProtocolCounters() {
    return {
        nativeToolCalls: 0,
        contentToolCalls: 0,
        badArgs: 0,
        unknownTools: 0,
        lengthExits: 0,
        emptyReplies: 0,
        reasoningRounds: 0,
        escalatedRounds: 0,
        thinkToolCalls: 0,
        exploreCalls: 0,
        exploreQueryRepeats: 0,
        exploreCapHits: 0,
        systemChars: 0,
        toolsChars: 0,
    };
}
function createProtocolAggregator(opts) {
    const protocol = emptyProtocolCounters();
    const samples = [];
    const sampleCap = opts?.sampleCap ?? SAMPLE_CAP;
    let contract;
    let configHash;
    let harnessRevision;
    let promptParts;
    return {
        observe(ev) {
            if (ev.kind !== 'protocol')
                return;
            const label = String(ev.label || '');
            if (label === 'sample') {
                let parsed = {};
                try {
                    parsed = JSON.parse(String(ev.detail || '{}'));
                }
                catch {
                    parsed = { reason: 'unparsed_sample', preview: String(ev.detail || '').slice(0, 500) };
                }
                if (samples.length < sampleCap) {
                    samples.push({ at: new Date().toISOString(), ...parsed });
                }
                return;
            }
            if (label === 'config') {
                try {
                    const parsed = JSON.parse(String(ev.detail || '{}'));
                    if (typeof parsed.contract === 'string')
                        contract = parsed.contract;
                    if (typeof parsed.configHash === 'string')
                        configHash = parsed.configHash;
                    if (typeof parsed.harnessRevision === 'number') {
                        harnessRevision = parsed.harnessRevision;
                    }
                }
                catch {
                    /* ignore */
                }
                return;
            }
            if (label === 'promptParts') {
                try {
                    promptParts = JSON.parse(String(ev.detail || '{}'));
                }
                catch {
                    promptParts = undefined;
                }
                return;
            }
            if (label === 'systemChars' || label === 'toolsChars') {
                protocol[label] = Number(ev.detail || 0) || 0;
                return;
            }
            if (exports.PROTOCOL_COUNTER_KEYS.includes(label)) {
                const key = label;
                protocol[key] += Number(ev.detail || 1) || 1;
            }
        },
        snapshot() {
            return {
                protocol: { ...protocol },
                samples: samples.slice(),
                sampleCount: samples.length,
                ...(promptParts ? { promptParts } : {}),
                ...(contract ? { contract } : {}),
                ...(configHash ? { configHash } : {}),
                ...(typeof harnessRevision === 'number' ? { harnessRevision } : {}),
            };
        },
    };
}
/** Repeat / explore ratio across runs (0 when too little explore evidence). */
function exploreThrashRate(runs, minExplore = 20) {
    let explore = 0;
    let repeats = 0;
    for (const r of runs) {
        explore += Number(r.protocol?.exploreCalls ?? 0) || 0;
        repeats += Number(r.protocol?.exploreQueryRepeats ?? 0) || 0;
    }
    if (explore < minExplore)
        return 0;
    return repeats / explore;
}
function ensureDirSync(dir) {
    fs.mkdirSync(dir, { recursive: true });
}
function flushRunTelemetry(input) {
    const snap = input.aggregator.snapshot();
    const contract = input.contract ?? snap.contract;
    const configHash = input.configHash ?? snap.configHash;
    const harnessRevision = input.harnessRevision ?? snap.harnessRevision;
    const record = {
        at: new Date().toISOString(),
        serverId: input.serverId,
        model: input.model,
        source: input.source,
        sessionId: input.sessionId,
        loopExit: input.loopExit,
        elapsedMs: input.elapsedMs,
        protocol: snap.protocol,
        sampleCount: snap.sampleCount,
        sampleReasons: snap.samples
            .map(s => String(s.reason || ''))
            .filter(Boolean)
            .slice(0, SAMPLE_CAP),
        ...(snap.promptParts ? { promptParts: snap.promptParts } : {}),
        ...(contract ? { contract } : {}),
        ...(configHash ? { configHash } : {}),
        ...(typeof harnessRevision === 'number' ? { harnessRevision } : {}),
    };
    const dir = input.profileDir ?? (0, paths_1.modelProfileDir)(input.serverId, input.model);
    ensureDirSync(dir);
    const runsPath = path.join(dir, 'runs.jsonl');
    fs.appendFileSync(runsPath, `${JSON.stringify(record)}\n`, 'utf8');
    const rollupPath = path.join(dir, 'rollup.json');
    const rollup = readRollup(rollupPath) ?? {
        serverId: input.serverId,
        model: input.model,
        updatedAt: record.at,
        runCount: 0,
        sums: emptyProtocolCounters(),
        recent: [],
    };
    rollup.runCount += 1;
    rollup.updatedAt = record.at;
    for (const key of exports.PROTOCOL_COUNTER_KEYS) {
        rollup.sums[key] = (rollup.sums[key] ?? 0) + record.protocol[key];
    }
    rollup.recent.push(record);
    if (rollup.recent.length > ROLLUP_WINDOW) {
        rollup.recent = rollup.recent.slice(-ROLLUP_WINDOW);
    }
    fs.writeFileSync(rollupPath, JSON.stringify(rollup, null, 2), 'utf8');
    return record;
}
function readRollup(rollupPath) {
    try {
        if (!fs.existsSync(rollupPath))
            return undefined;
        return JSON.parse(fs.readFileSync(rollupPath, 'utf8'));
    }
    catch {
        return undefined;
    }
}
function loadModelRollup(serverId, model, profileDir) {
    const dir = profileDir ?? (0, paths_1.modelProfileDir)(serverId, model);
    return readRollup(path.join(dir, 'rollup.json'));
}
function truncatedToolJsonRate(rollup) {
    const runs = rollup.recent;
    if (!runs.length)
        return 0;
    let hits = 0;
    for (const r of runs) {
        if (r.sampleReasons.some(x => x === 'truncated_tool_json'))
            hits += 1;
    }
    return hits / runs.length;
}
function leakedParamRate(rollup) {
    const runs = rollup.recent;
    if (!runs.length)
        return 0;
    let hits = 0;
    for (const r of runs) {
        if (r.sampleReasons.some(x => /leaked_param/.test(x)))
            hits += 1;
    }
    return hits / runs.length;
}
function lengthExitRate(rollup) {
    const runs = rollup.recent;
    if (!runs.length)
        return 0;
    let hits = 0;
    for (const r of runs) {
        if ((r.protocol.lengthExits ?? 0) > 0 || r.loopExit === 'length')
            hits += 1;
    }
    return hits / runs.length;
}
/** Runs that match a config hash (missing hash never matches a concrete hash). */
function runsForConfig(rollup, configHash) {
    if (!configHash)
        return [];
    return rollup.recent.filter(r => r.configHash === configHash);
}
function runsForSource(rollup, source) {
    return rollup.recent.filter(r => r.source === source);
}
/** Unrepaired XML/arg leaks only (repaired leaks do not drive hysteresis). */
function unrepairedLeakRate(runs) {
    if (!runs.length)
        return 0;
    let hits = 0;
    for (const r of runs) {
        if (r.sampleReasons.some(x => x === 'leaked_param_conflict'))
            hits += 1;
    }
    return hits / runs.length;
}
//# sourceMappingURL=protocolTelemetry.js.map