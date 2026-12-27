"use strict";
/**
 * OpenCode-style tool permissions: allow / ask / deny.
 * Tools with wildcard deny are removed from the LLM request (not only blocked at execute).
 * Pure — no vscode.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TOOL_GROUPS = exports.CORE = exports.WINDOWS_ADMIN_CORE = exports.INTERACTION_CORE = exports.SYSTEM_CORE = exports.COMPUTER_CORE = exports.BROWSER_CORE = exports.WEB_CORE = exports.EXPLORE_ALLOWED_TOOLS = exports.COACH_ALLOWED_TOOLS = exports.PLAN_ALLOWED_TOOLS = exports.ASK_ALLOWED_TOOLS = void 0;
exports.merge = merge;
exports.disabled = disabled;
exports.agentToolGroups = agentToolGroups;
exports.toolsForGroups = toolsForGroups;
exports.rulesetForProfile = rulesetForProfile;
exports.filterToolsByRuleset = filterToolsByRuleset;
exports.filterToolsByProfile = filterToolsByProfile;
/** edit/write/apply_patch share the OpenCode `edit` permission key. */
const EDIT_TOOLS = new Set(['edit', 'write', 'apply_patch']);
function permissionKeyForTool(tool) {
    return EDIT_TOOLS.has(tool) ? 'edit' : tool;
}
function wildcardMatch(value, pattern) {
    if (pattern === '*')
        return true;
    if (pattern === value)
        return true;
    // Simple prefix* suffix (e.g. browser_*)
    if (pattern.endsWith('*') && !pattern.slice(0, -1).includes('*')) {
        return value.startsWith(pattern.slice(0, -1));
    }
    return false;
}
function merge(...rulesets) {
    return rulesets.flat();
}
/**
 * Tools that must not appear in the LLM `tools` array.
 * Mirrors OpenCode Permission.disabled: only pattern "*" + deny removes a tool.
 * Prefix patterns like browser_* are applied by expanding into per-tool deny rules in profiles.
 */
function disabled(toolNames, ruleset) {
    const result = new Set();
    for (const tool of toolNames) {
        const key = permissionKeyForTool(tool);
        const rule = [...ruleset].reverse().find(r => wildcardMatch(key, r.permission));
        if (!rule)
            continue;
        if (rule.pattern === '*' && rule.action === 'deny') {
            result.add(tool);
        }
    }
    return result;
}
function denyAll() {
    return [{ permission: '*', pattern: '*', action: 'deny' }];
}
function allow(...names) {
    return names.map(permission => ({ permission, pattern: '*', action: 'allow' }));
}
/** Ask mode: read the repo + web (no writes / shell mutators). */
exports.ASK_ALLOWED_TOOLS = [
    'list',
    'read',
    'search',
    'search_history',
    'retrieve',
    'diagnostics',
    'symbols',
    'references',
    'definition',
    'git_status',
    'git_diff',
    'git_log',
    'git_blame',
    'open',
    'wiki_read',
    'wiki_search',
    'wiki_facts',
    'web_search',
    'web_fetch',
    'skill',
    'update_status',
    'todo_write',
    'create_goal',
    'update_goal',
    'rename_chat',
];
/** Plan-mode allow-list (same surface as legacy PLAN_MODE_TOOLS). */
exports.PLAN_ALLOWED_TOOLS = [
    'list',
    'read',
    'search',
    'search_history',
    'retrieve',
    'diagnostics',
    'symbols',
    'references',
    'definition',
    'git_status',
    'git_diff',
    'git_log',
    'git_blame',
    'open',
    'wiki_read',
    'wiki_search',
    'wiki_write',
    'wiki_fact',
    'wiki_facts',
    'update_status',
    'skill',
    'web_search',
    'web_fetch',
    'todo_write',
    'create_goal',
    'update_goal',
    'rename_chat',
    /** Draft/lock checks for the experiment loop (path-gated at execute). */
    'write',
    'edit',
    'apply_patch',
];
/** Method coach: JSON reply only; harness writes habits.json + SKILL.md. */
exports.COACH_ALLOWED_TOOLS = ['think', 'update_status'];
/** Explore / find-in-repo surface (no shell or writes). */
exports.EXPLORE_ALLOWED_TOOLS = [
    'read',
    'list',
    'search',
    'search_history',
    'retrieve',
    'diagnostics',
    'symbols',
    'references',
    'definition',
    'open',
    'skill',
    'update_status',
    'git_status',
    'git_diff',
    'git_log',
    'web_search',
    'web_fetch',
    'create_goal',
    'update_goal',
    'rename_chat',
];
const EXPLORE_ALLOWED = exports.EXPLORE_ALLOWED_TOOLS;
/**
 * Default Agent surface is CORE. web, browser, and computer are not in CORE;
 * they are optional groups from `codeforge.ai.toolGroups` (default empty) and mode toolGroups.
 */
exports.WEB_CORE = ['web_search', 'web_fetch', 'web_download'];
/** In-IDE browser tools the workbench already implements (CDP). */
exports.BROWSER_CORE = [
    'browser_navigate',
    'browser_snapshot',
    'browser_click',
    'browser_type',
    'browser_screenshot',
    'browser_hover',
    'browser_key',
    'browser_mouse',
    'browser_tabs',
];
/**
 * Agent build with no explicit groups gets the in-IDE browser and web tools.
 * An explicit list that omits `browser` or `web` is the opt-out (for example `['git']`).
 */
function agentToolGroups(configured, opts) {
    const groups = [
        ...new Set((configured ?? []).map(group => String(group).trim()).filter(Boolean)),
    ];
    if (!opts.agentBuild)
        return groups;
    if (groups.length === 0)
        return ['browser', 'web'];
    return groups;
}
/** Desktop control. Always listed on build; each turn still needs a grant. */
exports.COMPUTER_CORE = [
    'computer_screenshot',
    'computer_click',
    'computer_type',
    'computer_key',
    'computer_scroll',
    'computer_move',
    'computer_drag',
    'computer_hotkey',
    'computer_ocr',
    'computer_find_image',
];
/** Processes, live machine metrics, clipboard. */
exports.SYSTEM_CORE = ['process', 'system_monitor', 'clipboard'];
/** Talk to the person at the machine: notifications and blocking questions. */
exports.INTERACTION_CORE = ['notify_user', 'ask_user'];
/** Machine administration. Mutating actions always show the approval dialog. */
exports.WINDOWS_ADMIN_CORE = [
    'registry',
    'service',
    'scheduled_task',
    'package',
    'windows_account',
    'run_elevated',
];
/**
 * Code-turn surface (frontier plan §1b). Every request of a turn declares these same names, so the
 * tools block does not change between calls. Web, browser and computer are not here: they are the
 * `web`, `browser` and `computer` groups, enabled by config or agent mode. The task text never
 * decides it.
 */
exports.CORE = [
    'read',
    'edit',
    'write',
    'delete',
    'apply_patch',
    'list',
    'search',
    'search_history',
    'retrieve',
    'shell',
    'await_shell',
    'dotnet',
    'set_verify_command',
    'diagnostics',
    'todo_write',
    'submit_and_exit',
    'delegate_task',
    'think',
    'update_status',
    'skill',
    'create_goal',
    'update_goal',
    'rename_chat',
    'canvas_write',
];
exports.TOOL_GROUPS = {
    web: [...exports.WEB_CORE],
    browser: [...exports.BROWSER_CORE],
    computer: [...exports.COMPUTER_CORE],
    system: [...exports.SYSTEM_CORE],
    interaction: [...exports.INTERACTION_CORE],
    windows_admin: [...exports.WINDOWS_ADMIN_CORE],
    git: [
        'git_status',
        'git_diff',
        'git_log',
        'git_blame',
        'git_conflicts',
        'git_commit_msg',
        'git_add',
        'git_commit',
        'git_push',
        'gh_pr_create',
    ],
    wiki: ['wiki_read', 'wiki_search', 'wiki_write', 'wiki_fact', 'wiki_facts'],
    media: ['generate_image', 'canvas_write', 'voice_status'],
    notebook: ['edit_notebook'],
    navigation: ['symbols', 'references', 'definition'],
    files: ['delete', 'rename', 'open'],
};
function toolsForGroups(groups) {
    const out = [];
    for (const g of groups) {
        const key = String(g).trim();
        const list = exports.TOOL_GROUPS[key];
        if (list)
            out.push(...list);
    }
    return out;
}
function rulesetForProfile(profile, opts = {}) {
    switch (profile) {
        case 'status':
            return merge(denyAll(), allow('update_status'));
        case 'ask':
            return merge(denyAll(), allow(...exports.ASK_ALLOWED_TOOLS, ...(opts.mcpAvailable ? ['mcp_call'] : [])));
        case 'plan':
            return merge(denyAll(), allow(...exports.PLAN_ALLOWED_TOOLS, ...(opts.mcpAvailable ? ['mcp_call'] : [])));
        case 'coach':
            return merge(denyAll(), allow(...exports.COACH_ALLOWED_TOOLS));
        case 'explore':
            return merge(denyAll(), allow(...EXPLORE_ALLOWED, ...(opts.mcpAvailable ? ['mcp_call'] : [])));
        case 'build': {
            const extras = [...toolsForGroups(opts.toolGroups ?? [])];
            if (opts.mcpAvailable)
                extras.push('mcp_call');
            return merge(denyAll(), allow(...exports.CORE, ...extras));
        }
    }
}
function filterToolsByRuleset(allNames, ruleset) {
    const off = disabled(allNames, ruleset);
    return new Set(allNames.filter(n => !off.has(n)));
}
function filterToolsByProfile(allNames, profile, opts = {}) {
    return filterToolsByRuleset(allNames, rulesetForProfile(profile, opts));
}
//# sourceMappingURL=toolPermissions.js.map