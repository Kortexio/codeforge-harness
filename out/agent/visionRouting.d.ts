/**
 * Automatic vision-model routing for image attachments.
 *
 * A user can attach an image to a chat turn regardless of which server/model is
 * currently active. Only some models accept image input. This module decides,
 * for a turn that carries images, which configured server+model to actually call:
 *
 *  1. The active server/model, when it already accepts images — no switch.
 *  2. Another model on the active server, when that server has one — same
 *     server, no server switch, just a different model for this call.
 *  3. A model on a different configured, enabled server — a full switch,
 *     transparent to the user (same mechanism either way, from the caller's
 *     point of view it just resolves a target to call).
 *  4. Nothing: no server has an image-capable model anywhere in the user's
 *     configuration. Callers must not let the user attach images in this case
 *     (see {@link anyVisionModelAvailable}).
 *
 * Detection, in priority order:
 *  - `AiServer.visionModels`, filled in by "Refresh from API" when the server's
 *    `/v1/models` response carries capability metadata
 *    (see {@link modelsEntryAcceptsImages}).
 *  - A name heuristic, `modelLikelySupportsVision`, for servers/models that
 *    don't expose capability metadata (most cloud providers, Ollama tags).
 */
import type { AiServer, AiSettingsState } from '../settings/aiSettingsStore';
/** Name heuristic — fallback for servers/models with no measured vision capability. */
export declare function modelLikelySupportsVision(kind: AiServer['kind'], model: string | undefined): boolean;
/** Model ids on this server known, or believed, to accept image input. */
export declare function visionModelsForServer(server: AiServer): string[];
/** One `/v1/models` entry, as llama.cpp, llama-swap, OpenRouter or Ollama report it. */
export interface ModelsListEntry {
    id?: string;
    name?: string;
    model?: string;
    capabilities?: unknown;
    architecture?: {
        input_modalities?: unknown;
        modality?: unknown;
    };
    modalities?: {
        input?: unknown;
    };
}
export interface ModelsListResponse {
    data?: ModelsListEntry[];
    models?: ModelsListEntry[];
}
/**
 * Whether a `/v1/models` entry declares image input. Accepted shapes:
 *  - `capabilities: ["completion", "multimodal" | "vision"]` (llama.cpp, llama-swap, Ollama)
 *  - `architecture.input_modalities: ["text", "image"]` (OpenRouter, llama-swap)
 *  - `architecture.modality: "text+image->text"` (OpenRouter)
 *  - `modalities.input: ["text", "image"]`
 */
export declare function modelsEntryAcceptsImages(entry: ModelsListEntry): boolean;
/** Model ids in a `/v1/models` (`data[]`) or Ollama (`models[]`) response that declare image input. */
export declare function visionModelIdsFromModelsResponse(data: ModelsListResponse): string[];
export declare function serverSupportsVision(server: AiServer): boolean;
export interface VisionRoute {
    serverId: string;
    model: string;
    /** True when this is exactly the already-active server + model — no switch happened. */
    sameAsActive: boolean;
}
/**
 * Every vision-capable server+model, in priority order: active server/model
 * first (no switch), then another model on the active server, then every
 * other configured, enabled server. Local setups commonly keep only one
 * model process up at a time (manual swap, or a swap-manager like
 * llama-swap) — the caller is expected to probe reachability and fall
 * through the list rather than assume the first candidate is actually up.
 */
export declare function candidateVisionRoutes(state: AiSettingsState, activeServerId: string | undefined, activeModel: string | undefined): VisionRoute[];
/**
 * Pick the server+model to use for a turn that carries image attachments.
 * Returns `null` when no configured, enabled server has an image-capable model.
 */
export declare function resolveVisionRoute(state: AiSettingsState, activeServerId: string | undefined, activeModel: string | undefined): VisionRoute | null;
/** Whether at least one configured, enabled server has an image-capable model — gates the attach-image UI. */
export declare function anyVisionModelAvailable(state: AiSettingsState): boolean;
/**
 * Quick "is this server actually up" check — a local llama.cpp/llama-swap setup
 * commonly keeps only one model process running at a time (manual swap, or a
 * swap manager that unloads the previous model), so a server can be "enabled"
 * in settings and still be unreachable right now. One short-timeout GET against
 * the OpenAI-compat models endpoint; any HTTP response (even an error status)
 * counts as reachable — only a network failure or timeout counts as down.
 */
export declare function isServerReachable(server: AiServer, timeoutMs?: number): Promise<boolean>;
/**
 * Walk {@link candidateVisionRoutes} in priority order and return the first one
 * whose server actually answers. The already-active server is never probed —
 * the caller is already talking to it, so skip the extra round trip.
 * Returns `null` when every vision-capable candidate is configured but down
 * (the common case for a one-model-at-a-time local setup when the loaded model
 * isn't the vision one right now) — the caller must drop the image rather than
 * fail the whole turn.
 */
export declare function resolveReachableVisionRoute(state: AiSettingsState, activeServerId: string | undefined, activeModel: string | undefined, probeTimeoutMs?: number): Promise<VisionRoute | null>;
