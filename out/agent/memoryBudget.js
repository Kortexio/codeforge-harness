"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.memoryBlocksCharBudget = memoryBlocksCharBudget;
exports.fitMemoryBlocks = fitMemoryBlocks;
/**
 * One character ceiling for the memory blocks injected into the system prompt
 * (prior transcript, work records, environment). Proportional to the context
 * window so a 16k model is not handed a fixed 9k dump.
 */
function memoryBlocksCharBudget(contextTokens) {
    const tokens = contextTokens >= 2048 ? contextTokens : 32768;
    const ceiling = tokens >= 32000 ? 7000 : tokens >= 16000 ? 4800 : 2800;
    return Math.min(ceiling, Math.max(1600, Math.floor(tokens * 0.22)));
}
/**
 * Keep blocks in order until the shared ceiling is full. Later blocks are
 * dropped first so the prior transcript wins over a long checkpoint.
 */
function fitMemoryBlocks(blocks, cap) {
    const kept = [];
    let used = 0;
    for (const block of blocks) {
        const text = block.trim();
        if (!text)
            continue;
        const room = cap - used;
        if (room < 200)
            break;
        if (text.length <= room) {
            kept.push(text);
            used += text.length + 2;
            continue;
        }
        kept.push(`${text.slice(0, Math.max(0, room - 1))}\n…`);
        break;
    }
    return kept;
}
//# sourceMappingURL=memoryBudget.js.map