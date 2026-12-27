"use strict";
/**
 * Moonshot Kimi K2 / K2-Thinking / K2.6 sentinel tokens. Singular/plural section wrapper
 * variants exist (`tool_call_section_begin` vs `tool_calls_section_begin`). The id format is
 * load-bearing: `functions.{name}:{idx}` — `requestPrep.normalizeToolCallIds` keeps replayed
 * history in this shape so the model does not see OpenAI-style ids and leak again.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.kimiParser = void 0;
const safety_1 = require("./safety");
const SECTION_RE = /<\|tool_calls?_section_begin\|>([\s\S]*?)<\|tool_calls?_section_end\|>/gi;
const CALL_RE = /<\|tool_call_begin\|>\s*functions\.([A-Za-z0-9_.:-]+)\s*:\s*(\d+)\s*<\|tool_call_argument_begin\|>([\s\S]*?)<\|tool_call_end\|>/gi;
const DETECT_RE = /<\|tool_calls?_section_(?:begin|end)\|>|<\|tool_call_(?:begin|end|argument_begin)\|>/i;
exports.kimiParser = {
    id: 'kimi',
    detect(text) {
        return DETECT_RE.test(text);
    },
    parse(text, ctx) {
        const masked = (0, safety_1.maskCodeFences)(text);
        if (!DETECT_RE.test(masked))
            return { calls: [], cleanedText: text };
        let calls = [];
        const spans = [];
        const sectionRe = new RegExp(SECTION_RE.source, 'gi');
        let sm;
        while ((sm = sectionRe.exec(masked))) {
            const callRe = new RegExp(CALL_RE.source, 'gi');
            let cm;
            let any = false;
            while ((cm = callRe.exec(sm[1]))) {
                try {
                    const args = JSON.parse(cm[3].trim());
                    calls.push({ id: `functions.${cm[1]}:${cm[2]}`, type: 'function', function: { name: cm[1], arguments: JSON.stringify(args) } });
                    any = true;
                }
                catch {
                    /* skip malformed call inside the section */
                }
            }
            if (any)
                spans.push([sm.index, sm.index + sm[0].length]);
        }
        calls = (0, safety_1.requireKnownTool)(calls, ctx.toolNames);
        if (!calls.length)
            return { calls: [], cleanedText: text };
        const cleanedText = (0, safety_1.removeSpans)(text, spans).trim();
        return { calls, cleanedText };
    },
};
//# sourceMappingURL=kimi.js.map