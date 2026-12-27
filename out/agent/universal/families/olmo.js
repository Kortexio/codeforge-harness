"use strict";
/**
 * OLMo3: `<function_calls>` wrapping one pythonic call per line
 * (`func(arg1="val", arg2=2)`), newline-delimited, no per-call id.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.olmoParser = void 0;
const safety_1 = require("./safety");
const llama_1 = require("./llama");
const BLOCK_RE = /<function_calls>([\s\S]*?)<\/function_calls>/gi;
const LINE_RE = /^\s*([A-Za-z_][A-Za-z0-9_.]*)\(([^)]*)\)\s*$/;
const DETECT_RE = /<function_calls>/i;
exports.olmoParser = {
    id: 'olmo',
    detect(text) {
        return DETECT_RE.test(text);
    },
    parse(text, ctx) {
        const masked = (0, safety_1.maskCodeFences)(text);
        if (!DETECT_RE.test(masked))
            return { calls: [], cleanedText: text };
        let calls = [];
        const spans = [];
        const blockRe = new RegExp(BLOCK_RE.source, 'gi');
        let bm;
        while ((bm = blockRe.exec(masked))) {
            const lines = bm[1].split('\n');
            let any = false;
            for (const line of lines) {
                const lm = LINE_RE.exec(line);
                if (!lm)
                    continue;
                const args = (0, llama_1.parsePythonicArgs)(lm[2]);
                if (!args)
                    continue;
                calls.push({ id: `olmo_${calls.length}`, type: 'function', function: { name: lm[1], arguments: JSON.stringify(args) } });
                any = true;
            }
            if (any)
                spans.push([bm.index, bm.index + bm[0].length]);
        }
        calls = (0, safety_1.requireKnownTool)(calls, ctx.toolNames);
        if (!calls.length)
            return { calls: [], cleanedText: text };
        const cleanedText = (0, safety_1.removeSpans)(text, spans).trim();
        return { calls, cleanedText };
    },
};
//# sourceMappingURL=olmo.js.map