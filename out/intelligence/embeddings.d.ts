/**
 * Provider embeddings (OpenAI-compatible /embeddings).
 */
import { AiSettingsStore } from '../settings/aiSettingsStore';
export declare function setEmbeddingsSettingsStore(store: AiSettingsStore): void;
export declare function embedTexts(texts: string[]): Promise<number[][]>;
/**
 * Endpoint for /embeddings. Only `codeforge.ai.embeddingBaseUrl` counts: the chat server is never
 * used for embeddings by default, because it has one slot and embeddings would take it from the
 * first turn. A value equal to the chat server's base URL is also refused. Null = no embeddings
 * (the retrieve stays lexical).
 */
export declare function embeddingsEndpoint(): {
    base: string;
    apiKey: string;
    model: string;
} | null;
export declare function hasEmbeddingsEndpoint(): boolean;
