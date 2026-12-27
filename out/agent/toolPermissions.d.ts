/**
 * OpenCode-style tool permissions: allow / ask / deny.
 * Tools with wildcard deny are removed from the LLM request (not only blocked at execute).
 * Pure — no vscode.
 */
export type PermissionAction = 'allow' | 'ask' | 'deny';
export interface PermissionRule {
    permission: string;
    pattern: string;
    action: PermissionAction;
}
export type PermissionRuleset = PermissionRule[];
export type ToolPermissionProfile = 'build' | 'explore' | 'plan' | 'status' | 'coach' | 'ask';
export declare function merge(...rulesets: PermissionRuleset[]): PermissionRuleset;
/**
 * Tools that must not appear in the LLM `tools` array.
 * Mirrors OpenCode Permission.disabled: only pattern "*" + deny removes a tool.
 * Prefix patterns like browser_* are applied by expanding into per-tool deny rules in profiles.
 */
export declare function disabled(toolNames: string[], ruleset: PermissionRuleset): Set<string>;
/** Ask mode: read the repo + web (no writes / shell mutators). */
export declare const ASK_ALLOWED_TOOLS: readonly ["list", "read", "search", "search_history", "retrieve", "diagnostics", "symbols", "references", "definition", "git_status", "git_diff", "git_log", "git_blame", "open", "wiki_read", "wiki_search", "wiki_facts", "web_search", "web_fetch", "skill", "update_status", "todo_write", "create_goal", "update_goal", "rename_chat"];
/** Plan-mode allow-list (same surface as legacy PLAN_MODE_TOOLS). */
export declare const PLAN_ALLOWED_TOOLS: readonly ["list", "read", "search", "search_history", "retrieve", "diagnostics", "symbols", "references", "definition", "git_status", "git_diff", "git_log", "git_blame", "open", "wiki_read", "wiki_search", "wiki_write", "wiki_fact", "wiki_facts", "update_status", "skill", "web_search", "web_fetch", "todo_write", "create_goal", "update_goal", "rename_chat", "write", "edit", "apply_patch"];
/** Method coach: JSON reply only; harness writes habits.json + SKILL.md. */
export declare const COACH_ALLOWED_TOOLS: readonly ["think", "update_status"];
/** Explore / find-in-repo surface (no shell or writes). */
export declare const EXPLORE_ALLOWED_TOOLS: readonly ["read", "list", "search", "search_history", "retrieve", "diagnostics", "symbols", "references", "definition", "open", "skill", "update_status", "git_status", "git_diff", "git_log", "web_search", "web_fetch", "create_goal", "update_goal", "rename_chat"];
/**
 * Default Agent surface is CORE. web, browser, and computer are not in CORE;
 * they are optional groups from `codeforge.ai.toolGroups` (default empty) and mode toolGroups.
 */
export declare const WEB_CORE: readonly ["web_search", "web_fetch", "web_download"];
/** In-IDE browser tools the workbench already implements (CDP). */
export declare const BROWSER_CORE: readonly ["browser_navigate", "browser_snapshot", "browser_click", "browser_type", "browser_screenshot", "browser_hover", "browser_key", "browser_mouse", "browser_tabs"];
/**
 * Agent build with no explicit groups gets the in-IDE browser and web tools.
 * An explicit list that omits `browser` or `web` is the opt-out (for example `['git']`).
 */
export declare function agentToolGroups(configured: readonly string[] | undefined, opts: {
    agentBuild: boolean;
}): string[];
/** Desktop control. Always listed on build; each turn still needs a grant. */
export declare const COMPUTER_CORE: readonly ["computer_screenshot", "computer_click", "computer_type", "computer_key", "computer_scroll", "computer_move", "computer_drag", "computer_hotkey", "computer_ocr", "computer_find_image"];
/** Processes, live machine metrics, clipboard. */
export declare const SYSTEM_CORE: readonly ["process", "system_monitor", "clipboard"];
/** Talk to the person at the machine: notifications and blocking questions. */
export declare const INTERACTION_CORE: readonly ["notify_user", "ask_user"];
/** Machine administration. Mutating actions always show the approval dialog. */
export declare const WINDOWS_ADMIN_CORE: readonly ["registry", "service", "scheduled_task", "package", "windows_account", "run_elevated"];
/**
 * Code-turn surface (frontier plan §1b). Every request of a turn declares these same names, so the
 * tools block does not change between calls. Web, browser and computer are not here: they are the
 * `web`, `browser` and `computer` groups, enabled by config or agent mode. The task text never
 * decides it.
 */
export declare const CORE: readonly ["read", "edit", "write", "delete", "apply_patch", "list", "search", "search_history", "retrieve", "shell", "await_shell", "dotnet", "set_verify_command", "diagnostics", "todo_write", "submit_and_exit", "delegate_task", "think", "update_status", "skill", "create_goal", "update_goal", "rename_chat", "canvas_write"];
export declare const TOOL_GROUPS: {
    readonly web: readonly ["web_search", "web_fetch", "web_download"];
    readonly browser: readonly ["browser_navigate", "browser_snapshot", "browser_click", "browser_type", "browser_screenshot", "browser_hover", "browser_key", "browser_mouse", "browser_tabs"];
    readonly computer: readonly ["computer_screenshot", "computer_click", "computer_type", "computer_key", "computer_scroll", "computer_move", "computer_drag", "computer_hotkey", "computer_ocr", "computer_find_image"];
    readonly system: readonly ["process", "system_monitor", "clipboard"];
    readonly interaction: readonly ["notify_user", "ask_user"];
    readonly windows_admin: readonly ["registry", "service", "scheduled_task", "package", "windows_account", "run_elevated"];
    readonly git: readonly ["git_status", "git_diff", "git_log", "git_blame", "git_conflicts", "git_commit_msg", "git_add", "git_commit", "git_push", "gh_pr_create"];
    readonly wiki: readonly ["wiki_read", "wiki_search", "wiki_write", "wiki_fact", "wiki_facts"];
    readonly media: readonly ["generate_image", "canvas_write", "voice_status"];
    readonly notebook: readonly ["edit_notebook"];
    readonly navigation: readonly ["symbols", "references", "definition"];
    readonly files: readonly ["delete", "rename", "open"];
};
export type ToolGroupName = keyof typeof TOOL_GROUPS;
export declare function toolsForGroups(groups: Iterable<string>): string[];
export interface ProfileOptions {
    /** Include mcp_call when MCP tools are connected. */
    mcpAvailable?: boolean;
    /** @deprecated delegate_task is always in build; kept for callers. */
    exploreSubagent?: boolean;
    /**
     * Enabled optional tool groups for the build profile
     * (from config + agent mode). Ignored for other profiles.
     */
    toolGroups?: string[];
}
export declare function rulesetForProfile(profile: ToolPermissionProfile, opts?: ProfileOptions): PermissionRuleset;
export declare function filterToolsByRuleset(allNames: string[], ruleset: PermissionRuleset): Set<string>;
export declare function filterToolsByProfile(allNames: string[], profile: ToolPermissionProfile, opts?: ProfileOptions): Set<string>;
