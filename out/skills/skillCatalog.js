"use strict";
/**
 * Unified skill catalog + body lookup for the on-demand `skill` tool.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.listSkillCatalog = listSkillCatalog;
exports.formatSkillCatalogForTool = formatSkillCatalogForTool;
exports.resolveSkillBody = resolveSkillBody;
exports.buildForcedSkillSection = buildForcedSkillSection;
const governanceStore_1 = require("../governance/governanceStore");
const skillsRulesLoader_1 = require("./skillsRulesLoader");
function clipText(s, max) {
    const t = s.trim();
    return t.length <= max ? t : t.slice(0, max - 1) + '…';
}
function norm(s) {
    return s.trim().toLowerCase();
}
/** Catalog lines for the skill tool description (id/title/description only). */
function listSkillCatalog() {
    const seen = new Set();
    const out = [];
    const push = (id, title, description) => {
        const key = norm(id) || norm(title);
        if (!key || seen.has(key))
            return;
        seen.add(key);
        seen.add(norm(title));
        out.push({
            id,
            title,
            description: (description || '').trim().slice(0, 160),
        });
    };
    try {
        for (const s of (0, governanceStore_1.getGovernanceStore)().getState().skills.filter(x => x.enabled)) {
            push(s.id, s.title, s.description);
        }
    }
    catch {
        /* ignore */
    }
    try {
        for (const s of (0, skillsRulesLoader_1.getSkillsRules)().listSkills()) {
            if (s.enabled === false)
                continue;
            push(s.id, s.title, s.description);
        }
    }
    catch {
        /* ignore */
    }
    return out;
}
function formatSkillCatalogForTool(maxChars = 8000) {
    const entries = listSkillCatalog();
    if (!entries.length)
        return '(no skills registered)';
    const lines = entries.map(e => {
        const desc = e.description ? ` — ${e.description}` : '';
        return `- ${e.id}: ${e.title}${desc}`;
    });
    let text = lines.join('\n');
    if (text.length > maxChars) {
        text = text.slice(0, maxChars - 1) + '…';
    }
    return text;
}
/** Resolve skill body by id or title (governance first, then disk). */
function resolveSkillBody(name) {
    const q = norm(name);
    if (!q)
        return null;
    try {
        const gov = (0, governanceStore_1.getGovernanceStore)()
            .getState()
            .skills.find(s => s.enabled && (norm(s.id) === q || norm(s.title) === q || norm(s.id).endsWith(':' + q)));
        if (gov) {
            return { title: gov.title, body: gov.content.trim() };
        }
    }
    catch {
        /* ignore */
    }
    try {
        const disk = (0, skillsRulesLoader_1.getSkillsRules)()
            .listSkills()
            .find((s) => s.enabled !== false &&
            (norm(s.id) === q || norm(s.title) === q || norm(s.id).endsWith(':' + q)));
        if (disk) {
            return { title: disk.title, body: disk.content.trim() };
        }
    }
    catch {
        /* ignore */
    }
    return null;
}
/** Forced skill bodies for lean system (weak harness, razor, mode hints). */
function buildForcedSkillSection(forceSkillIds) {
    if (!forceSkillIds.length)
        return '';
    const blocks = [];
    const seen = new Set();
    for (const id of forceSkillIds) {
        const key = norm(id);
        if (!key || seen.has(key))
            continue;
        seen.add(key);
        const resolved = resolveSkillBody(id);
        if (!resolved?.body)
            continue;
        blocks.push(`### ${resolved.title}\n${clipText(resolved.body, 1200)}`);
    }
    if (!blocks.length)
        return '';
    return ['## Forced Skills', ...blocks].join('\n\n');
}
//# sourceMappingURL=skillCatalog.js.map