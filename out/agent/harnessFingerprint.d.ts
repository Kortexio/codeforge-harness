/**
 * Stable fingerprints for what the model receives (contract) and which knobs
 * were active (config). Learners only trust runs stamped with the current hashes.
 */
import { type ModelProfile } from './modelProfile';
/**
 * Hash of the tool+system contract and default profile the model sees.
 * Optional toolSchemas lets the caller include the live AGENT_TOOLS surface.
 */
export declare function contractFingerprint(opts?: {
    toolSchemas?: unknown;
    contractText?: string;
}): string;
/** Hash of the runtime knobs that change behavior for a given model profile. */
export declare function profileConfigHash(profile: ModelProfile, harnessRevision?: number): string;
export type RunConfigStamp = {
    contract: string;
    configHash: string;
    harnessRevision: number;
};
export declare function stampForProfile(profile: ModelProfile, harnessRevision?: number, toolSchemas?: unknown): RunConfigStamp;
