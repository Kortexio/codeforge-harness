"use strict";
/**
 * Extract camelCase / PascalCase / snake_case symbols and multi-segment paths
 * from fixture and task text. Used to keep learned harness notes from naming
 * benchmark-specific identifiers.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractIdentifiersFromText = extractIdentifiersFromText;
exports.extractIdentifiersFromFiles = extractIdentifiersFromFiles;
exports.listTextFiles = listTextFiles;
exports.firstMatchingToken = firstMatchingToken;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const IDENT_RE = /\b[A-Za-z][A-Za-z0-9]*(?:[A-Z][a-z0-9]+)+\b|\b[a-z]+(?:_[a-z0-9]+)+\b|\b[A-Z]+(?:_[A-Z0-9]+)+\b/g;
const PATH_RE = /(?:^|[\s"'`(])((?:[A-Za-z0-9_.-]+\/){1,}[A-Za-z0-9_.-]+)/g;
const STOP = new Set([
    'module',
    'exports',
    'require',
    'function',
    'return',
    'const',
    'import',
    'export',
    'class',
    'string',
    'number',
    'boolean',
    'object',
    'undefined',
    'describe',
    'assert',
    'strict',
    'equal',
    'throws',
    'before',
    'after',
    'test',
    'node',
    'path',
    'join',
    'readFileSync',
    'writeFileSync',
    'JSON',
    'Date',
    'Error',
    'Array',
    'Object',
    'Promise',
]);
function extractIdentifiersFromText(text) {
    const out = new Set();
    const src = String(text ?? '');
    for (const m of src.matchAll(IDENT_RE)) {
        const tok = m[0];
        if (tok.length < 4)
            continue;
        if (STOP.has(tok))
            continue;
        const parts = tok.includes('_')
            ? tok.split('_').filter(Boolean)
            : tok.replace(/([a-z])([A-Z])/g, '$1 $2').split(/\s+/);
        if (parts.length < 2)
            continue;
        out.add(tok);
    }
    for (const m of src.matchAll(PATH_RE)) {
        const p = m[1];
        if (!p || p.split('/').length < 2)
            continue;
        if (/\.(md|json|js|ts|cs|py)$/i.test(p) || p.includes('/'))
            out.add(p);
    }
    return [...out].sort((a, b) => a.localeCompare(b));
}
/** Walk files under roots and collect identifiers. Non-files are skipped. */
function extractIdentifiersFromFiles(filePaths) {
    const out = new Set();
    for (const fp of filePaths) {
        try {
            if (!fs.existsSync(fp) || !fs.statSync(fp).isFile())
                continue;
            const text = fs.readFileSync(fp, 'utf8');
            for (const t of extractIdentifiersFromText(text))
                out.add(t);
        }
        catch {
            /* skip unreadable */
        }
    }
    return [...out].sort((a, b) => a.localeCompare(b));
}
/** Recursively list text-like files under a directory. */
function listTextFiles(root, max = 200) {
    const out = [];
    if (!fs.existsSync(root))
        return out;
    const walk = (dir) => {
        if (out.length >= max)
            return;
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const e of entries) {
            if (out.length >= max)
                return;
            const full = path.join(dir, e.name);
            if (e.isDirectory()) {
                if (e.name === 'node_modules' || e.name === '.git')
                    continue;
                walk(full);
            }
            else if (e.isFile() && /\.(md|json|js|ts|cs|txt|mjs|cjs)$/i.test(e.name)) {
                out.push(full);
            }
        }
    };
    walk(root);
    return out;
}
/** First token from `tokens` that appears in `text` (case-sensitive whole-token / path). */
function firstMatchingToken(text, tokens) {
    const body = String(text ?? '');
    if (!body || !tokens.length)
        return undefined;
    for (const tok of tokens) {
        if (!tok)
            continue;
        if (tok.includes('/') || tok.includes('.')) {
            if (body.includes(tok))
                return tok;
            continue;
        }
        const re = new RegExp(`\\b${escapeRegExp(tok)}\\b`);
        if (re.test(body))
            return tok;
    }
    return undefined;
}
function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
//# sourceMappingURL=fixtureIdentifiers.js.map