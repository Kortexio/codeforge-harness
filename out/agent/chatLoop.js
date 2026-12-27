"use strict";
/**
 * Parse /loop arguments for the IDE session timer.
 * Intervals: 30s, 5m, 1h. `/loop stop` clears the timer.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseLoopArgs = parseLoopArgs;
const UNIT_MS = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
};
function parseLoopArgs(args) {
    const raw = String(args ?? '').trim();
    if (!raw) {
        return { error: 'Usage: /loop <interval> <prompt>  e.g. /loop 5m run the tests. /loop stop ends it.' };
    }
    if (/^stop$/i.test(raw))
        return { stop: true };
    const match = /^(\d+)\s*([smh])\s+(.+)$/i.exec(raw);
    if (!match) {
        return { error: 'Usage: /loop <interval> <prompt>  e.g. /loop 5m run the tests. /loop stop ends it.' };
    }
    const n = Number(match[1]);
    const unit = match[2].toLowerCase();
    const prompt = match[3].trim();
    if (!Number.isFinite(n) || n <= 0) {
        return { error: 'Loop interval must be a positive number.' };
    }
    if (!prompt) {
        return { error: 'Loop prompt is required.' };
    }
    const intervalMs = n * UNIT_MS[unit];
    if (intervalMs < 15_000) {
        return { error: 'Loop interval must be at least 15s.' };
    }
    return { stop: false, intervalMs, prompt };
}
//# sourceMappingURL=chatLoop.js.map