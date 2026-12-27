/**
 * Online hysteresis: flip profile knobs at run start from protocol rollup signals.
 * Quality knobs (spec-check, orchestrator) are never flipped here — only protocol/cost.
 *
 * Cooldown is structural: after a flip, configHash changes, so the window of matching
 * chat runs restarts empty until enough new evidence arrives.
 */
import { type ProtocolRollup } from './protocolTelemetry';
import type { ModelProfile } from './modelProfile';
export type HysteresisResult = {
    profile: ModelProfile;
    changed: boolean;
    flips: Array<{
        rule: string;
        from: unknown;
        to: unknown;
    }>;
};
/**
 * Apply online rules over chat runs that match the current config hash.
 * Returns a new profile object when something flips.
 */
export declare function applyOnlineHysteresis(profile: ModelProfile): HysteresisResult;
/** Test helper: trunc rate over an arbitrary run list (chat-only paths use unrepairedLeakRate). */
export declare function truncatedToolJsonRateCompat(rollup: ProtocolRollup): number;
