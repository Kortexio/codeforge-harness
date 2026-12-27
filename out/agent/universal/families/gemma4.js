"use strict";
/**
 * Gemma 4 marker (`<|tool_call>call:Name{args}<tool_call|>`, llama.cpp #22786 / #21680).
 * The argument body is frequently not valid JSON (fused braces, e.g. `{count` or a bare `$`
 * where a key was expected) — that is not a grammar problem, it is the truncated/garbled-JSON
 * case the existing retry path already handles. This parser recovers the call shape and tries
 * a couple of light JSON repairs; if the body still does not parse, it returns the call with a
 * `__invalidJson` sentinel so `schemaRepair` rejects it and the caller retries with the error,
 * instead of silently guessing arguments.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.gemma4Parser = void 0;
const safety_1 = require("./safety");
const CALL_RE = /<\|tool_call>\s*call\s*:\s*([A-Za-z0-9_.:-]+)\s*(\{[\s\S]*?\})\s*<tool_call\|>/gi;
const DANGLING_RE = /<\|tool_call>\s*call\s*:\s*([A-Za-z0-9_.:-]+)\s*(\{[\s\S]*)$/i;
const DETECT_RE = /<\|tool_call>\s*call\s*:/i;
function tryParseArgs(raw) {
    try {
        return JSON.parse(raw);
    }
    catch {
        /* fall through to light repair */
    }
    // Light repair: quote bare keys, drop trailing commas. Conservative — bail on anything
    // weirder (fused `{count` / stray `$`) rather than guess.
    const repaired = raw
        .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":')
        .replace(/,\s*([}\]])/g, '$1');
    try {
        return JSON.parse(repaired);
    }
    catch {
        return undefined;
    }
}
exports.gemma4Parser = {
    id: 'gemma4',
    detect(text) {
        return DETECT_RE.test(text);
    },
    parse(text, ctx) {
        const masked = (0, safety_1.maskCodeFences)(text);
        if (!DETECT_RE.test(masked))
            return { calls: [], cleanedText: text };
        let calls = [];
        const spans = [];
        const re = new RegExp(CALL_RE.source, 'gi');
        let m;
        while ((m = re.exec(masked))) {
            const name = m[1];
            const args = tryParseArgs(m[2]);
            calls.push({
                id: `gemma4_${calls.length}`,
                type: 'function',
                function: { name, arguments: args ? JSON.stringify(args) : JSON.stringify({ __invalidJson: m[2] }) },
            });
            spans.push([m.index, m.index + m[0].length]);
        }
        if (!calls.length) {
            const dm = DANGLING_RE.exec(masked);
            if (dm) {
                const args = tryParseArgs(dm[2]);
                if (args) {
                    calls.push({ id: 'gemma4_0', type: 'function', function: { name: dm[1], arguments: JSON.stringify(args) } });
                    spans.push([dm.index, dm.index + dm[0].length]);
                }
                else {
                    // Unterminated and unparseable — strip for hygiene only, no call.
                    const cleanedText = (0, safety_1.removeSpans)(text, [[dm.index, dm.index + dm[0].length]]).trim();
                    return { calls: [], cleanedText };
                }
            }
        }
        calls = (0, safety_1.requireKnownTool)(calls, ctx.toolNames);
        if (!calls.length)
            return { calls: [], cleanedText: text };
        const cleanedText = (0, safety_1.removeSpans)(text, spans).trim();
        return { calls, cleanedText };
    },
};
//# sourceMappingURL=gemma4.js.map