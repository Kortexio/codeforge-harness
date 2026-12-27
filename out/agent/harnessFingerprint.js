"use strict";
/**
 * Stable fingerprints for what the model receives (contract) and which knobs
 * were active (config). Learners only trust runs stamped with the current hashes.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.contractFingerprint = contractFingerprint;
exports.profileConfigHash = profileConfigHash;
exports.stampForProfile = stampForProfile;
const crypto_1 = require("crypto");
const toolContracts_1 = require("./toolContracts");
const modelProfile_1 = require("./modelProfile");
function sha256Hex(text) {
    return (0, crypto_1.createHash)('sha256').update(text, 'utf8').digest('hex').slice(0, 16);
}
function stableStringify(value) {
    if (value === null || typeof value !== 'object')
        return JSON.stringify(value);
    if (Array.isArray(value))
        return `[${value.map(stableStringify).join(',')}]`;
    const obj = value;
    const keys = Object.keys(obj).sort();
    return `{${keys.map(k => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}
/**
 * Hash of the tool+system contract and default profile the model sees.
 * Optional toolSchemas lets the caller include the live AGENT_TOOLS surface.
 */
function contractFingerprint(opts) {
    const contract = opts?.contractText ?? (0, toolContracts_1.buildToolSystemContract)(undefined);
    const defaults = (0, modelProfile_1.defaultModelProfile)('', '');
    const payload = [
        'v1',
        contract,
        stableStringify(opts?.toolSchemas ?? null),
        stableStringify({
            sampling: defaults.sampling,
            completion: defaults.completion,
            thinking: defaults.thinking,
            mutations: defaults.mutations,
            finish: defaults.finish,
            prompt: defaults.prompt,
            weak: defaults.weak,
            orchestrator: defaults.orchestrator,
        }),
    ].join('\n---\n');
    return sha256Hex(payload);
}
/** Hash of the runtime knobs that change behavior for a given model profile. */
function profileConfigHash(profile, harnessRevision = 0) {
    const payload = stableStringify({
        sampling: profile.sampling,
        completion: profile.completion,
        thinking: profile.thinking,
        mutations: profile.mutations,
        finish: profile.finish,
        prompt: profile.prompt,
        toolTransport: profile.toolTransport ?? 'native',
        weak: profile.weak,
        orchestrator: profile.orchestrator,
        harnessRevision,
    });
    return sha256Hex(payload);
}
function stampForProfile(profile, harnessRevision = 0, toolSchemas) {
    return {
        contract: contractFingerprint({ toolSchemas }),
        configHash: profileConfigHash(profile, harnessRevision),
        harnessRevision,
    };
}
//# sourceMappingURL=harnessFingerprint.js.map