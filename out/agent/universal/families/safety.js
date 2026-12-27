"use strict";
/**
 * Shared safety gates for grammar parsers (pi-tool-repair survey, "Design implications").
 * Every family parser is built on top of these so the travas are uniform, not per-parser.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.codeFenceRanges = codeFenceRanges;
exports.maskCodeFences = maskCodeFences;
exports.requireKnownTool = requireKnownTool;
exports.removeSpan = removeSpan;
exports.removeSpans = removeSpans;
exports.extractBalancedBraces = extractBalancedBraces;
exports.extractBalancedBrackets = extractBalancedBrackets;
/** Fenced code block spans (``` … ```), so a marker shown as an example is not executed. */
function codeFenceRanges(text) {
    const ranges = [];
    const re = /```[\s\S]*?```/g;
    let m;
    while ((m = re.exec(text)))
        ranges.push([m.index, m.index + m[0].length]);
    return ranges;
}
/**
 * Blank the interior of fenced code blocks (keep newlines, same length) so family regexes
 * run safely against the result: a match found here is guaranteed to be outside any fence,
 * and its indices/groups are identical to the original text (masking never shifts positions).
 */
function maskCodeFences(text) {
    return text.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' '));
}
/** Only keep calls whose name is one of the tools actually sent this turn. */
function requireKnownTool(calls, toolNames) {
    if (!toolNames.size)
        return calls;
    return calls.filter((c) => toolNames.has(c.function.name));
}
/** Remove a slice of the original text (by index/length found against the masked text). */
function removeSpan(text, start, length) {
    return text.slice(0, start) + text.slice(start + length);
}
/**
 * Remove spans in descending order so earlier indices stay valid while later ones are cut.
 */
function removeSpans(text, spans) {
    const sorted = [...spans].sort((a, b) => b[0] - a[0]);
    let out = text;
    for (const [start, end] of sorted) {
        out = removeSpan(out, start, end - start);
    }
    return out;
}
/**
 * Extract one balanced `{ … }` object starting at `text[openIndex] === '{'`, honoring quoted
 * strings (so a `}` inside a string value does not close early). Returns the substring
 * including both braces and the index right after the closing brace, or undefined if the
 * object never closes.
 */
function extractBalancedBraces(text, openIndex) {
    return extractBalanced(text, openIndex, '{', '}');
}
/** Same as `extractBalancedBraces`, for a `[ … ]` array. */
function extractBalancedBrackets(text, openIndex) {
    return extractBalanced(text, openIndex, '[', ']');
}
function extractBalanced(text, openIndex, open, close) {
    if (text[openIndex] !== open)
        return undefined;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = openIndex; i < text.length; i++) {
        const ch = text[i];
        if (inString) {
            if (escaped) {
                escaped = false;
            }
            else if (ch === '\\') {
                escaped = true;
            }
            else if (ch === '"') {
                inString = false;
            }
            continue;
        }
        if (ch === '"') {
            inString = true;
            continue;
        }
        if (ch === open)
            depth++;
        else if (ch === close) {
            depth--;
            if (depth === 0)
                return { json: text.slice(openIndex, i + 1), endIndex: i + 1 };
        }
    }
    return undefined;
}
//# sourceMappingURL=safety.js.map