/**
 * Protocol telemetry aggregator + per-model rollup persistence.
 * Only consumes kind==='protocol' events from the agent loop (structural).
 */
import { modelSafeName } from '../storage/paths';
export declare const PROTOCOL_COUNTER_KEYS: readonly ["nativeToolCalls", "contentToolCalls", "badArgs", "unknownTools", "lengthExits", "emptyReplies", "reasoningRounds", "escalatedRounds", "thinkToolCalls", "exploreCalls", "exploreQueryRepeats", "exploreCapHits", "systemChars", "toolsChars"];
export type ProtocolCounterKey = (typeof PROTOCOL_COUNTER_KEYS)[number];
export type ProtocolCounters = Record<ProtocolCounterKey, number>;
export type ProtocolSample = {
    at: string;
    reason?: string;
    tool?: string;
    [key: string]: unknown;
};
export type ProtocolActivity = {
    kind?: string;
    label?: string;
    detail?: string;
};
declare const ROLLUP_WINDOW = 50;
export declare function emptyProtocolCounters(): ProtocolCounters;
export type ProtocolAggregator = {
    observe(ev: ProtocolActivity): void;
    snapshot(): {
        protocol: ProtocolCounters;
        samples: ProtocolSample[];
        sampleCount: number;
        promptParts?: Record<string, unknown>;
        contract?: string;
        configHash?: string;
        harnessRevision?: number;
    };
};
export declare function createProtocolAggregator(opts?: {
    sampleCap?: number;
}): ProtocolAggregator;
export type FlushRunTelemetryInput = {
    serverId: string;
    model: string;
    source: 'chat' | 'bench';
    sessionId?: string;
    loopExit?: string;
    elapsedMs?: number;
    aggregator: ProtocolAggregator;
    /** Override profile root (tests). */
    profileDir?: string;
    contract?: string;
    configHash?: string;
    harnessRevision?: number;
};
export type RunTelemetryRecord = {
    at: string;
    serverId: string;
    model: string;
    source: 'chat' | 'bench';
    sessionId?: string;
    loopExit?: string;
    elapsedMs?: number;
    protocol: ProtocolCounters;
    sampleCount: number;
    sampleReasons: string[];
    promptParts?: Record<string, unknown>;
    contract?: string;
    configHash?: string;
    harnessRevision?: number;
};
export type ProtocolRollup = {
    serverId: string;
    model: string;
    updatedAt: string;
    runCount: number;
    sums: ProtocolCounters;
    /** Last N runs (newest last). */
    recent: RunTelemetryRecord[];
};
/** Repeat / explore ratio across runs (0 when too little explore evidence). */
export declare function exploreThrashRate(runs: RunTelemetryRecord[], minExplore?: number): number;
export declare function flushRunTelemetry(input: FlushRunTelemetryInput): RunTelemetryRecord;
export declare function readRollup(rollupPath: string): ProtocolRollup | undefined;
export declare function loadModelRollup(serverId: string, model: string, profileDir?: string): ProtocolRollup | undefined;
export declare function truncatedToolJsonRate(rollup: ProtocolRollup): number;
export declare function leakedParamRate(rollup: ProtocolRollup): number;
export declare function lengthExitRate(rollup: ProtocolRollup): number;
/** Runs that match a config hash (missing hash never matches a concrete hash). */
export declare function runsForConfig(rollup: ProtocolRollup, configHash: string): RunTelemetryRecord[];
export declare function runsForSource(rollup: ProtocolRollup, source: 'chat' | 'bench'): RunTelemetryRecord[];
/** Unrepaired XML/arg leaks only (repaired leaks do not drive hysteresis). */
export declare function unrepairedLeakRate(runs: RunTelemetryRecord[]): number;
export { modelSafeName, ROLLUP_WINDOW };
