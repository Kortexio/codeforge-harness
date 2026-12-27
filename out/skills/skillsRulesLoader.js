"use strict";
/**
 * Load Skills and Rules from disk (.CodeForge / ~/.CodeForge / resources).
 * Supports Cursor-like .mdc / .md with YAML frontmatter (globs, alwaysApply, paths).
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
exports.SkillsRulesLoader = void 0;
exports.parseFrontmatter = parseFrontmatter;
exports.parseGlobs = parseGlobs;
exports.splitInlineList = splitInlineList;
exports.skillsMatchingHints = skillsMatchingHints;
exports.matchSkills = matchSkills;
exports.cookbookLines = cookbookLines;
exports.buildDiskPromptSection = buildDiskPromptSection;
exports.matchGlob = matchGlob;
exports.expandBraces = expandBraces;
exports.globToRegExp = globToRegExp;
exports.getSkillsRules = getSkillsRules;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const paths_1 = require("../storage/paths");
const sessionContext_1 = require("../storage/sessionContext");
class SkillsRulesLoader {
    skills = [];
    rules = [];
    extensionSkillDirs = [];
    extensionRuleDirs = [];
    listSkills() {
        return [...this.skills];
    }
    listRules() {
        return [...this.rules];
    }
    registerSkillsDir(dir, _scope = 'extension') {
        const normalized = path.resolve(dir);
        if (!this.extensionSkillDirs.includes(normalized)) {
            this.extensionSkillDirs.push(normalized);
        }
        return {
            dispose: () => {
                this.extensionSkillDirs = this.extensionSkillDirs.filter(d => d !== normalized);
            },
        };
    }
    registerRulesDir(dir, _scope = 'extension') {
        const normalized = path.resolve(dir);
        if (!this.extensionRuleDirs.includes(normalized)) {
            this.extensionRuleDirs.push(normalized);
        }
        return {
            dispose: () => {
                this.extensionRuleDirs = this.extensionRuleDirs.filter(d => d !== normalized);
            },
        };
    }
    async reload(extensionPath) {
        this.skills = [];
        // Safety / build-loop defaults live in governance builtins; disk rules only add to them.
        this.rules = [];
        if (extensionPath) {
            await this.loadDir(path.join(extensionPath, 'resources', 'skills'), 'global', 'skill');
            await this.loadDir(path.join(extensionPath, 'resources', 'rules'), 'system', 'rule');
        }
        for (const dir of this.extensionSkillDirs) {
            await this.loadDir(dir, 'extension', 'skill');
        }
        for (const dir of this.extensionRuleDirs) {
            await this.loadDir(dir, 'extension', 'rule');
        }
        const homes = new Set([(0, paths_1.homeRoot)(), path.join(os.homedir(), '.CodeForge')]);
        for (const home of homes) {
            await this.loadDir(path.join(home, 'skills'), 'global', 'skill');
            await this.loadDir(path.join(home, 'rules'), 'user', 'rule');
        }
        const ws = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (ws) {
            await this.loadDir(path.join(ws, '.opencode', 'skills'), 'workspace', 'skill');
            await this.loadDir(path.join(ws, '.opencode', 'rules'), 'workspace', 'rule');
            await this.loadDir(path.join(ws, '.CodeForge', 'skills'), 'workspace', 'skill');
            await this.loadDir(path.join(ws, '.CodeForge', 'rules'), 'workspace', 'rule');
        }
    }
    matchingSkills(query) {
        return matchSkills(this.skills.filter(s => s.enabled !== false), query);
    }
    /** Cookbook lines (`- CS0246 …`) for the given error codes, from any loaded skill. */
    cookbookHints(codes) {
        return cookbookLines(this.skills, codes);
    }
    /** Rules that always apply, or match any of the given relative/absolute paths. */
    activeRules(filePaths = []) {
        const normPaths = filePaths.map(normalizePath);
        return this.rules.filter(r => {
            if (r.enabled === false)
                return false;
            if (r.alwaysApply)
                return true;
            if (!r.globs.length)
                return false;
            return normPaths.some(p => r.globs.some(g => matchGlob(g, p)));
        });
    }
    buildPromptSection(task, filePaths = [], charBudget = 3500, skillHints = []) {
        const hinted = skillsMatchingHints(this.skills, skillHints);
        const hintedIds = new Set(hinted.map(s => s.id));
        const matched = this.matchingSkills(task)
            .filter(s => !hintedIds.has(s.id))
            .slice(0, 3);
        return buildDiskPromptSection([...hinted, ...matched], this.activeRules(filePaths).slice(0, 12), charBudget);
    }
    async loadDir(dir, scope, kind) {
        let entries = [];
        try {
            entries = await fs.readdir(dir);
        }
        catch {
            return;
        }
        for (const name of entries) {
            const full = path.join(dir, name);
            const lower = name.toLowerCase();
            // Nested Cursor-style skills: skills/<id>/SKILL.md
            if (kind === 'skill' && !lower.endsWith('.md') && !lower.endsWith('.mdc')) {
                try {
                    const st = await fs.stat(full);
                    if (st.isDirectory()) {
                        for (const nested of ['SKILL.md', 'skill.md']) {
                            const nestedPath = path.join(full, nested);
                            try {
                                await fs.access(nestedPath);
                                await this.loadSkillOrRuleFile(nestedPath, name, scope, kind);
                                break;
                            }
                            catch {
                                /* try next */
                            }
                        }
                    }
                }
                catch {
                    /* skip */
                }
                continue;
            }
            if (!lower.endsWith('.md') && !lower.endsWith('.mdc'))
                continue;
            await this.loadSkillOrRuleFile(full, name, scope, kind);
        }
    }
    async loadSkillOrRuleFile(filePath, name, scope, kind) {
        try {
            const raw = await fs.readFile(filePath, 'utf8');
            const parsed = parseFrontmatter(raw);
            const title = (typeof parsed.meta.name === 'string' && parsed.meta.name) ||
                (typeof parsed.meta.title === 'string' && parsed.meta.title) ||
                name.replace(/\.(mdc|md)$/i, '');
            const enabled = parsed.meta.enabled !== false && parsed.meta.enabled !== 'false';
            if (kind === 'skill') {
                this.skills.push({
                    id: `${scope}:${title}`,
                    scope: scope,
                    title,
                    content: parsed.body,
                    description: typeof parsed.meta.description === 'string'
                        ? parsed.meta.description
                        : undefined,
                    triggers: extractTriggers(parsed.body, title, parsed.meta),
                    enabled,
                    filePath,
                });
            }
            else {
                const declaredPaths = parsed.meta.globs !== undefined || parsed.meta.paths !== undefined;
                const globs = parseGlobs(parsed.meta.globs ?? parsed.meta.paths);
                let alwaysApply = parsed.meta.alwaysApply === true || parsed.meta.alwaysApply === 'true';
                if (!alwaysApply &&
                    parsed.meta.alwaysApply !== false &&
                    parsed.meta.alwaysApply !== 'false') {
                    // Only promote to alwaysApply when no path filter was declared.
                    alwaysApply = !declaredPaths && globs.length === 0;
                }
                if (declaredPaths && globs.length === 0) {
                    console.warn(`[CodeForge] rule "${title}" declared globs/paths but none parsed — leaving inactive`);
                    alwaysApply = false;
                }
                this.rules.push({
                    id: `${scope}:${title}`,
                    scope: scope,
                    title,
                    content: parsed.body,
                    description: typeof parsed.meta.description === 'string'
                        ? parsed.meta.description
                        : undefined,
                    globs,
                    alwaysApply,
                    enabled,
                    filePath,
                });
            }
        }
        catch {
            /* skip */
        }
    }
}
exports.SkillsRulesLoader = SkillsRulesLoader;
/** Strip BOM and parse simple YAML frontmatter (inline + block lists). */
function parseFrontmatter(raw) {
    const text = raw.replace(/^\uFEFF/, '');
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) {
        return { meta: {}, body: text.trim() };
    }
    const meta = {};
    const lines = m[1].split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const idx = line.indexOf(':');
        if (idx <= 0)
            continue;
        const key = line.slice(0, idx).trim();
        if (!key || key.startsWith('#'))
            continue;
        const valRaw = line.slice(idx + 1).trim();
        // Block list: key:\n  - a\n  - b
        if (!valRaw) {
            const items = [];
            while (i + 1 < lines.length) {
                const next = lines[i + 1];
                const listItem = /^\s*-\s+(.*)$/.exec(next);
                if (!listItem)
                    break;
                i += 1;
                items.push(unquote(listItem[1].trim()));
            }
            if (items.length) {
                meta[key] = items;
                continue;
            }
            meta[key] = '';
            continue;
        }
        if (valRaw === 'true') {
            meta[key] = true;
        }
        else if (valRaw === 'false') {
            meta[key] = false;
        }
        else if ((valRaw.startsWith('"') && valRaw.endsWith('"')) ||
            (valRaw.startsWith("'") && valRaw.endsWith("'"))) {
            meta[key] = valRaw.slice(1, -1);
        }
        else if (valRaw.startsWith('[') && valRaw.endsWith(']')) {
            meta[key] = splitInlineList(valRaw.slice(1, -1));
        }
        else {
            meta[key] = valRaw;
        }
    }
    return { meta, body: m[2].trim() };
}
function parseGlobs(raw) {
    if (Array.isArray(raw)) {
        return raw.map(String).map(s => s.trim()).filter(Boolean);
    }
    if (typeof raw === 'string' && raw.trim()) {
        const t = raw.trim();
        if (t.startsWith('[') && t.endsWith(']')) {
            return splitInlineList(t.slice(1, -1));
        }
        return [t];
    }
    return [];
}
/** Split CSV-like list respecting braces {a,b} and quotes. */
function splitInlineList(raw) {
    const out = [];
    let cur = '';
    let depth = 0;
    let quote = null;
    for (let i = 0; i < raw.length; i++) {
        const c = raw[i];
        if (quote) {
            if (c === quote && raw[i - 1] !== '\\')
                quote = null;
            cur += c;
            continue;
        }
        if (c === '"' || c === "'") {
            quote = c;
            cur += c;
            continue;
        }
        if (c === '{') {
            depth += 1;
            cur += c;
            continue;
        }
        if (c === '}') {
            depth = Math.max(0, depth - 1);
            cur += c;
            continue;
        }
        if (c === ',' && depth === 0) {
            const item = unquote(cur.trim());
            if (item)
                out.push(item);
            cur = '';
            continue;
        }
        cur += c;
    }
    const last = unquote(cur.trim());
    if (last)
        out.push(last);
    return out;
}
function unquote(s) {
    if ((s.startsWith('"') && s.endsWith('"')) ||
        (s.startsWith("'") && s.endsWith("'"))) {
        return s.slice(1, -1);
    }
    return s;
}
function extractTriggers(content, title, meta) {
    // Only explicit triggers and the title: description words matched almost every request.
    const triggers = [title];
    if (Array.isArray(meta.triggers)) {
        triggers.push(...meta.triggers.map(String));
    }
    const match = content.match(/^triggers:\s*\[([^\]]+)\]/im);
    if (match) {
        triggers.push(...match[1]
            .split(',')
            .map(s => s.trim().replace(/^["']|["']$/g, ''))
            .filter(Boolean));
    }
    return Array.from(new Set(triggers.filter(Boolean)));
}
function normalizePath(p) {
    return p.replace(/\\/g, '/');
}
function phraseRegex(phrase) {
    const esc = phrase.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}(?=$|[^\\p{L}\\p{N}])`, 'iu');
}
/**
 * Skills named by an agent mode: exact id, title, or trigger (case-insensitive).
 * Hints shorter than 2 characters are ignored.
 */
function skillsMatchingHints(skills, hints) {
    const wanted = new Set(hints.map(h => h.trim().toLowerCase()).filter(h => h.length >= 2));
    if (!wanted.size)
        return [];
    const out = [];
    const seen = new Set();
    for (const skill of skills) {
        const keys = [skill.id, skill.title, ...(skill.triggers ?? [])]
            .map(s => s.trim().toLowerCase())
            .filter(s => s.length >= 2);
        if (!keys.some(k => wanted.has(k)))
            continue;
        if (seen.has(skill.id))
            continue;
        seen.add(skill.id);
        out.push(skill);
    }
    return out;
}
/** Skills whose title or an explicit trigger appears in the request as a whole word/phrase. */
function matchSkills(skills, query) {
    const q = query.toLowerCase();
    return skills.filter(s => s.triggers.some(t => t.trim().length >= 2 && phraseRegex(t).test(q)));
}
/** `- CODE …` lines for the given codes (first match per code). */
function cookbookLines(skills, codes) {
    const out = [];
    for (const code of [...new Set(codes.map(c => c.toUpperCase()))]) {
        const re = new RegExp(`^\\s*[-*]\\s*\\**${code}\\b`, 'i');
        for (const s of skills) {
            const line = s.content.split(/\r?\n/).find(l => re.test(l));
            if (line) {
                out.push(line.trim().replace(/^[-*]\s*/, ''));
                break;
            }
        }
    }
    return out;
}
/**
 * Disk rules + skills for the prompt. Instruction blocks are never cut: each goes in whole,
 * or as its description plus the file to `read` for the full text, or is left out.
 */
function buildDiskPromptSection(skills, rules, charBudget) {
    let remaining = charBudget;
    const take = (full, short) => {
        const pick = full.length <= remaining ? full : short && short.length <= remaining ? short : '';
        if (pick)
            remaining -= pick.length + 1;
        return pick;
    };
    const pointer = (p) => (p ? ` (full text: read \`${p}\`)` : '');
    const ruleLines = rules
        .map(r => take(`- ${r.title}: ${r.content.trim()}`, r.description ? `- ${r.title}: ${r.description.trim()}${pointer(r.filePath)}` : ''))
        .filter(Boolean);
    const skillBlocks = skills
        .map(s => take(`### ${s.title}\n${s.content.trim()}`, `### ${s.title}\n${(s.description || s.triggers.slice(1, 6).join(', ')).trim()}${pointer(s.filePath)}`))
        .filter(Boolean);
    const parts = [];
    if (ruleLines.length)
        parts.push('## Disk Rules', ...ruleLines);
    if (skillBlocks.length)
        parts.push('## Relevant Disk Skills', ...skillBlocks);
    return parts.join('\n');
}
/** Minimal glob: **, *, ?, and {a,b} brace expansion. */
function matchGlob(pattern, filePath) {
    const pat = normalizePath(pattern);
    const fp = normalizePath(filePath);
    const candidates = [fp, fp.replace(/^\/+/, ''), path.posix.basename(fp)];
    for (const expanded of expandBraces(pat)) {
        const rx = globToRegExp(expanded);
        if (candidates.some(c => rx.test(c)))
            return true;
    }
    return false;
}
function expandBraces(glob) {
    const m = /\{([^{}]+)\}/.exec(glob);
    if (!m)
        return [glob];
    const alts = m[1].split(',').map(s => s.trim()).filter(Boolean);
    const out = [];
    for (const alt of alts) {
        const next = glob.slice(0, m.index) + alt + glob.slice(m.index + m[0].length);
        out.push(...expandBraces(next));
    }
    return out.length ? out : [glob];
}
function globToRegExp(glob) {
    let s = '';
    for (let i = 0; i < glob.length; i++) {
        const c = glob[i];
        if (c === '*' && glob[i + 1] === '*') {
            s += '.*';
            i++;
            if (glob[i + 1] === '/')
                i++;
            continue;
        }
        if (c === '*') {
            s += '[^/]*';
            continue;
        }
        if (c === '?') {
            s += '[^/]';
            continue;
        }
        if ('.()+|^$[]{}!'.includes(c)) {
            s += '\\' + c;
            continue;
        }
        s += c;
    }
    return new RegExp(`^${s}$`, 'i');
}
const skillsSlots = new Map();
const skillsFallback = { value: undefined };
function getSkillsRules() {
    return (0, sessionContext_1.sessionBound)(skillsSlots, skillsFallback, () => new SkillsRulesLoader());
}
//# sourceMappingURL=skillsRulesLoader.js.map