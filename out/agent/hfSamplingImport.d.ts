/**
 * Pull sampling defaults from Hugging Face `generation_config.json` (and known
 * family non-thinking presets from model cards) into a ModelProfile.
 */
import type { ModelProfile } from './modelProfile';
import type { ProfileSamplingFields } from './llmThinking';
export type ProfileSamplingSlice = ProfileSamplingFields;
export type HfGenerationConfig = {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    min_p?: number;
    presence_penalty?: number;
    repetition_penalty?: number;
    do_sample?: boolean;
};
export declare function guessHfRepoId(model: string): string | undefined;
export declare function generationConfigToSlice(cfg: HfGenerationConfig): ProfileSamplingSlice;
export declare function knownNonThinkingPreset(modelOrRepo: string): ProfileSamplingSlice | undefined;
export declare function fetchHfGenerationConfig(repoId: string, fetchImpl?: typeof fetch): Promise<HfGenerationConfig>;
/**
 * Apply HF thinking defaults (from generation_config) and, when known, the
 * family non-thinking card values onto plan / toolReasoning / toolThinking / plain.
 */
export declare function applyHfSamplingToProfile(profile: ModelProfile, opts: {
    thinking: ProfileSamplingSlice;
    nonThinking?: ProfileSamplingSlice;
}): ModelProfile;
