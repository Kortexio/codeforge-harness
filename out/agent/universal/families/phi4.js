"use strict";
/**
 * Microsoft Phi-4-mini tool-call marker: `functools[{"name": …, "arguments": {…}}, …]` — a
 * literal `functools` prefix followed by a JSON array of call objects.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.phi4Parser = void 0;
const safety_1 = require("./safety");
const DETECT_RE = /\bfunctools\s*\[/i;
const START_RE = /\bfunctools\s*(\[)/gi;
exports.phi4Parser = {
    id: 'phi4',
    detect(text) {
        return DETECT_RE.test(text);
    },
    parse(text, ctx) {
        const masked = (0, safety_1.maskCodeFences)(text);
        if (!DETECT_RE.test(masked))
            return { calls: [], cleanedText: text };
        let calls = [];
        const spans = [];
        const re = new RegExp(START_RE.source, 'gi');
        let m;
        while ((m = re.exec(masked))) {
            const openIndex = m.index + m[0].length - 1;
            const obj = (0, safety_1.extractBalancedBrackets)(masked, openIndex);
            if (!obj)
                continue;
            try {
                const arr = JSON.parse(obj.json);
                let any = false;
                for (const item of arr) {
                    if (typeof item.name !== 'string')
                        continue;
                    const args = (item.arguments ?? item.args ?? {});
                    calls.push({
                        id: `phi4_${calls.length}`,
                        type: 'function',
                        function: { name: item.name, arguments: JSON.stringify(typeof args === 'object' && args ? args : {}) },
                    });
                    any = true;
                }
                if (any)
                    spans.push([m.index, obj.endIndex]);
            }
            catch {
                /* malformed — leave as text */
            }
        }
        calls = (0, safety_1.requireKnownTool)(calls, ctx.toolNames);
        if (!calls.length)
            return { calls: [], cleanedText: text };
        const cleanedText = (0, safety_1.removeSpans)(text, spans).trim();
        return { calls, cleanedText };
    },
};
//# sourceMappingURL=phi4.js.map