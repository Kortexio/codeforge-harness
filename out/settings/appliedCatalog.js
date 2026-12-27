"use strict";
/**
 * What the agent actually applies: governance items plus disk skills/rules and MCP servers.
 * Disk skills and rules can be edited and disabled. A disk skill body enters the prompt only when the agent calls `skill`.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildAppliedCatalog = buildAppliedCatalog;
exports.formatAlwaysApplyDiskRules = formatAlwaysApplyDiskRules;
function skillOrigin(scope) {
    if (scope === 'extension' || scope === 'system')
        return 'extension';
    if (scope === 'user' || scope === 'global')
        return 'user';
    return 'workspace';
}
function ruleOrigin(scope) {
    if (scope === 'extension' || scope === 'system')
        return 'extension';
    if (scope === 'user')
        return 'user';
    return 'workspace';
}
function buildAppliedCatalog(input) {
    const skills = input.governance.skills.map(s => ({
        id: s.id,
        title: s.title,
        origin: 'governance',
        delivery: 'prompt',
        enabled: s.enabled,
        toggle: true,
    }));
    const seen = new Set(skills.map(s => s.id.toLowerCase()));
    for (const s of input.diskSkills) {
        const key = s.id.toLowerCase();
        if (seen.has(key))
            continue;
        seen.add(key);
        skills.push({
            id: s.id,
            title: s.title,
            origin: skillOrigin(s.scope),
            delivery: 'skill-tool',
            enabled: s.enabled !== false,
            toggle: true,
        });
    }
    const rules = input.governance.rules.map(r => ({
        id: r.id,
        title: r.title,
        origin: 'governance',
        delivery: 'prompt',
        enabled: r.enabled,
        alwaysApply: true,
        toggle: true,
    }));
    for (const r of input.diskRules) {
        rules.push({
            id: r.id,
            title: r.title,
            origin: ruleOrigin(r.scope),
            delivery: r.alwaysApply ? 'prompt' : 'loop',
            enabled: r.enabled !== false,
            alwaysApply: r.alwaysApply,
            toggle: true,
        });
    }
    return {
        skills,
        rules,
        policies: input.governance.policies.map(p => ({
            id: p.id,
            title: p.title,
            enabled: p.enabled,
            effect: p.enabled
                ? p.content.trim() || p.description || 'Enabled policy in the agent loop.'
                : 'Disabled. The loop does not apply this policy.',
        })),
        guardrails: input.governance.guardrails.map(g => ({
            id: g.id,
            title: g.title,
            gateId: g.gateId,
            enabled: g.enabled,
            effect: g.enabled
                ? g.content.trim() || g.description || `Hard gate ${g.gateId} in the agent loop.`
                : 'Disabled. The loop does not enforce this gate.',
        })),
        mcp: input.mcpServers.map(m => ({
            id: m.id,
            name: m.name || m.id,
            enabled: m.enabled !== false,
            transport: m.transport || (m.url ? 'http' : 'stdio'),
        })),
    };
}
function formatAlwaysApplyDiskRules(rules, charBudget = 1800) {
    const applied = rules.filter(r => r.enabled !== false && r.alwaysApply);
    if (!applied.length)
        return '';
    let remaining = charBudget;
    const lines = [];
    for (const r of applied) {
        const full = `- ${r.title}: ${r.content.trim()}`;
        const short = r.description ? `- ${r.title}: ${r.description.trim()}` : '';
        const pick = full.length <= remaining ? full : short && short.length <= remaining ? short : '';
        if (!pick)
            continue;
        lines.push(pick);
        remaining -= pick.length + 1;
    }
    if (!lines.length)
        return '';
    return ['## Disk Rules', ...lines].join('\n');
}
//# sourceMappingURL=appliedCatalog.js.map