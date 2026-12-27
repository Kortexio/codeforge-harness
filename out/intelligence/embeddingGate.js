"use strict";
/**
 * When background embedding work may call the embeddings endpoint.
 *
 * The chat server usually has one slot. An embedding pass on that server, run while the activation
 * or a file change happens, takes the slot before the first turn. So the pass runs only when a
 * separate embeddings endpoint is configured (see embeddingsEndpoint) and no agent turn is in flight.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.beginAgentTurn = beginAgentTurn;
exports.endAgentTurn = endAgentTurn;
exports.agentTurnInFlight = agentTurnInFlight;
exports.canRunBackgroundEmbeddings = canRunBackgroundEmbeddings;
let turnsInFlight = 0;
/** Called when an agent run starts. Must be paired with endAgentTurn in a finally. */
function beginAgentTurn() {
    turnsInFlight += 1;
}
function endAgentTurn() {
    turnsInFlight = Math.max(0, turnsInFlight - 1);
}
function agentTurnInFlight() {
    return turnsInFlight > 0;
}
/**
 * True when a background embedding pass may run now. `hasEndpoint` is embeddingsEndpoint() !== null;
 * `mode` is codeforge.ai.semanticIndex.
 */
function canRunBackgroundEmbeddings(opts) {
    return opts.mode === 'auto' && opts.hasEndpoint && !agentTurnInFlight();
}
//# sourceMappingURL=embeddingGate.js.map