/**
 * When background embedding work may call the embeddings endpoint.
 *
 * The chat server usually has one slot. An embedding pass on that server, run while the activation
 * or a file change happens, takes the slot before the first turn. So the pass runs only when a
 * separate embeddings endpoint is configured (see embeddingsEndpoint) and no agent turn is in flight.
 */
/** Called when an agent run starts. Must be paired with endAgentTurn in a finally. */
export declare function beginAgentTurn(): void;
export declare function endAgentTurn(): void;
export declare function agentTurnInFlight(): boolean;
/**
 * True when a background embedding pass may run now. `hasEndpoint` is embeddingsEndpoint() !== null;
 * `mode` is codeforge.ai.semanticIndex.
 */
export declare function canRunBackgroundEmbeddings(opts: {
    mode: 'auto' | 'off';
    hasEndpoint: boolean;
}): boolean;
