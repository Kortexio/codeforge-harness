"use strict";
/**
 * Llama 3.1 / 3.2 / 3.3 / 4, `<|python_tag|>` prefix (llama3_json / llama3_pythonic). Body is
 * either a JSON object (`{"name": …, "parameters": {…}}`) or a pythonic call
 * (`func_name(key="value", n=1)`). Llama 3.2 sometimes emits the call with no start token at
 * all — that bare-JSON case is already covered by the generic prose-JSON path in
 * `toolCallParsing.ts`, so this parser only handles the tagged form.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.llamaParser = void 0;
exports.splitTopLevel = splitTopLevel;
exports.parsePythonLiteral = parsePythonLiteral;
exports.parsePythonicArgs = parsePythonicArgs;
const safety_1 = require("./safety");
const TAG = '<\\|python_tag\\|>';
const DETECT_RE = new RegExp(TAG, 'i');
const JSON_START_RE = new RegExp(`${TAG}\\s*(\\{)`, 'gi');
const PYTHONIC_RE = new RegExp(`${TAG}\\s*([A-Za-z_][A-Za-z0-9_.]*)\\s*\\(([^)]*)\\)`, 'gi');
function splitTopLevel(args) {
    const parts = [];
    let depth = 0;
    let inStr = null;
    let current = '';
    for (let i = 0; i < args.length; i++) {
        const ch = args[i];
        if (inStr) {
            current += ch;
            if (ch === inStr && args[i - 1] !== '\\')
                inStr = null;
            continue;
        }
        if (ch === '"' || ch === "'") {
            inStr = ch;
            current += ch;
            continue;
        }
        if (ch === '[' || ch === '(')
            depth++;
        if (ch === ']' || ch === ')')
            depth--;
        if (ch === ',' && depth === 0) {
            parts.push(current);
            current = '';
            continue;
        }
        current += ch;
    }
    if (current.trim())
        parts.push(current);
    return parts;
}
function parsePythonLiteral(raw) {
    const v = raw.trim();
    if (v === 'True')
        return true;
    if (v === 'False')
        return false;
    if (v === 'None')
        return null;
    if (/^-?\d+(\.\d+)?$/.test(v))
        return Number(v);
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        return v.slice(1, -1);
    }
    if (v.startsWith('[') && v.endsWith(']')) {
        try {
            return JSON.parse(v.replace(/'/g, '"').replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null'));
        }
        catch {
            return v;
        }
    }
    return v;
}
function parsePythonicArgs(argsStr) {
    if (!argsStr.trim())
        return {};
    const out = {};
    for (const part of splitTopLevel(argsStr)) {
        const eq = part.indexOf('=');
        if (eq < 0)
            return undefined;
        const key = part.slice(0, eq).trim();
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key))
            return undefined;
        out[key] = parsePythonLiteral(part.slice(eq + 1));
    }
    return out;
}
exports.llamaParser = {
    id: 'llama',
    detect(text) {
        return DETECT_RE.test(text);
    },
    parse(text, ctx) {
        const masked = (0, safety_1.maskCodeFences)(text);
        if (!DETECT_RE.test(masked))
            return { calls: [], cleanedText: text };
        let calls = [];
        const spans = [];
        const jsonRe = new RegExp(JSON_START_RE.source, 'gi');
        let jm;
        while ((jm = jsonRe.exec(masked))) {
            const openIndex = jm.index + jm[0].length - 1;
            const obj = (0, safety_1.extractBalancedBraces)(masked, openIndex);
            if (!obj)
                continue;
            try {
                const parsed = JSON.parse(obj.json);
                const name = parsed.name;
                if (typeof name !== 'string')
                    continue;
                const args = (parsed.parameters ?? parsed.arguments ?? {});
                calls.push({ id: `llama_${calls.length}`, type: 'function', function: { name, arguments: JSON.stringify(args) } });
                spans.push([jm.index, obj.endIndex]);
            }
            catch {
                /* leave as text */
            }
        }
        if (!calls.length) {
            const pyRe = new RegExp(PYTHONIC_RE.source, 'gi');
            let pm;
            while ((pm = pyRe.exec(masked))) {
                const args = parsePythonicArgs(pm[2]);
                if (!args)
                    continue;
                calls.push({ id: `llama_${calls.length}`, type: 'function', function: { name: pm[1], arguments: JSON.stringify(args) } });
                spans.push([pm.index, pm.index + pm[0].length]);
            }
        }
        calls = (0, safety_1.requireKnownTool)(calls, ctx.toolNames);
        if (!calls.length)
            return { calls: [], cleanedText: text };
        const cleanedText = (0, safety_1.removeSpans)(text, spans).trim();
        return { calls, cleanedText };
    },
};
//# sourceMappingURL=llama.js.map