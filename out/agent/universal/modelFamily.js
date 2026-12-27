"use strict";
/**
 * Static, versioned per-model-family profiles (no learning/adaptation — see `PARITY.md`).
 * A model that matches no profile gets no grammar parsers and no thinking-field translation,
 * only the existing generic normalizer (`toolCallNormalizer.ts`) and `schemaRepair.ts`.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_MODEL_FAMILY_PROFILES = void 0;
exports.matchesProfile = matchesProfile;
exports.resolveModelFamilyProfile = resolveModelFamilyProfile;
const defaults_json_1 = __importDefault(require("./defaults.json"));
exports.DEFAULT_MODEL_FAMILY_PROFILES = defaults_json_1.default.profiles;
function matchesProfile(modelId, profile) {
    const id = modelId.toLowerCase();
    return profile.match.some((p) => id.includes(p.toLowerCase()));
}
/** Returns `undefined` when nothing matches — the no-profile case is a valid, expected outcome. */
function resolveModelFamilyProfile(input) {
    const profiles = input.profiles ?? exports.DEFAULT_MODEL_FAMILY_PROFILES;
    let base;
    if (input.explicitFamily) {
        base = profiles.find((p) => p.id === input.explicitFamily);
    }
    if (!base) {
        base = profiles.find((p) => matchesProfile(input.modelId, p));
    }
    if (!base)
        return undefined;
    if (input.explicitThinkingFormat && input.explicitThinkingFormat !== base.thinkingFormat) {
        return { ...base, thinkingFormat: input.explicitThinkingFormat };
    }
    return base;
}
//# sourceMappingURL=modelFamily.js.map