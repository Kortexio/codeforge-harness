"use strict";
/**
 * gpt-oss Harmony format leaked as plain text on OpenAI-compatible endpoints (Ollama and
 * similar): `to=functions.NAME ... <|message|>{...}<|call|>`, or the bare `to=functions.NAME
 * {...}` fragment when the channel tokens were stripped by the server.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.harmonyParser = void 0;
const safety_1 = require("./safety");
const DETECT_RE = /to=functions\.[A-Za-z0-9_.:-]+/i;
const CALL_START_RE = /to=functions\.([A-Za-z0-9_.:-]+)[^{]*?(\{)/gi;
exports.harmonyParser = {
    id: 'harmony',
    detect(text) {
        return DETECT_RE.test(text);
    },
    parse(text, ctx) {
        const masked = (0, safety_1.maskCodeFences)(text);
        if (!DETECT_RE.test(masked))
            return { calls: [], cleanedText: text };
        let calls = [];
        const spans = [];
        const re = new RegExp(CALL_START_RE.source, 'gi');
        let m;
        while ((m = re.exec(masked))) {
            const openIndex = m.index + m[0].length - 1; // index of the '{'
            const obj = (0, safety_1.extractBalancedBraces)(masked, openIndex);
            if (!obj)
                continue;
            try {
                const args = JSON.parse(obj.json);
                calls.push({ id: `harmony_${calls.length}`, type: 'function', function: { name: m[1], arguments: JSON.stringify(args) } });
                // Include a trailing <|call|>/<|end|> marker in the removed span when present.
                const tailRe = /^\s*(?:<\|call\|>|<\|end\|>)?/i;
                const tail = tailRe.exec(masked.slice(obj.endIndex));
                const end = obj.endIndex + (tail ? tail[0].length : 0);
                spans.push([m.index, end]);
            }
            catch {
                /* malformed JSON — leave as text, do not guess */
            }
        }
        calls = (0, safety_1.requireKnownTool)(calls, ctx.toolNames);
        if (!calls.length)
            return { calls: [], cleanedText: text };
        const cleanedText = (0, safety_1.removeSpans)(text, spans).trim();
        return { calls, cleanedText };
    },
};
//# sourceMappingURL=harmony.js.map