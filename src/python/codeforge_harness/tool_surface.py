"""Same tool surface as the Node harness: CORE + groups + mode + weak + mutation."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Iterable

from .paths import contract_dir, prefs_file
from .state_db import count_sessions

ASK_ALLOWED = [
    "list", "read", "search", "search_history", "retrieve", "diagnostics", "symbols",
    "references", "definition", "git_status", "git_diff", "git_log", "git_blame", "open",
    "wiki_read", "wiki_search", "wiki_facts", "web_search", "web_fetch", "skill",
    "update_status", "todo_write", "create_goal", "update_goal", "rename_chat",
]
EXPLORE_ALLOWED = [
    "read", "list", "search", "search_history", "retrieve", "diagnostics", "symbols",
    "references", "definition", "open", "skill", "update_status", "git_status", "git_diff",
    "git_log", "web_search", "web_fetch", "create_goal", "update_goal", "rename_chat",
]
PLAN_ALLOWED = [
    "list", "read", "search", "search_history", "retrieve", "diagnostics", "symbols",
    "references", "definition", "git_status", "git_diff", "git_log", "git_blame", "open",
    "wiki_read", "wiki_search", "wiki_write", "wiki_fact", "wiki_facts", "update_status",
    "skill", "web_search", "web_fetch", "todo_write", "create_goal", "update_goal",
    "rename_chat", "write", "edit", "apply_patch",
]
CORE = [
    "read", "edit", "write", "delete", "apply_patch", "list", "search", "search_history",
    "retrieve", "shell", "await_shell", "dotnet", "set_verify_command", "diagnostics",
    "todo_write", "submit_and_exit", "delegate_task", "think", "update_status", "skill",
    "create_goal", "update_goal", "rename_chat", "canvas_write",
]
TOOL_GROUPS: dict[str, list[str]] = {
    "web": ["web_search", "web_fetch", "web_download"],
    "browser": [
        "browser_navigate", "browser_snapshot", "browser_click", "browser_type",
        "browser_screenshot", "browser_hover", "browser_key", "browser_mouse", "browser_tabs",
    ],
    "computer": [
        "computer_screenshot", "computer_click", "computer_type", "computer_key",
        "computer_scroll", "computer_move", "computer_drag", "computer_hotkey",
        "computer_ocr", "computer_find_image",
    ],
    "system": ["process", "system_monitor", "clipboard"],
    "interaction": ["notify_user", "ask_user"],
    "windows_admin": [
        "registry", "service", "scheduled_task", "package", "windows_account", "run_elevated",
    ],
    "git": [
        "git_status", "git_diff", "git_log", "git_blame", "git_conflicts", "git_commit_msg",
        "git_add", "git_commit", "git_push", "gh_pr_create",
    ],
    "wiki": ["wiki_read", "wiki_search", "wiki_write", "wiki_fact", "wiki_facts"],
    "media": ["generate_image", "canvas_write", "voice_status"],
    "notebook": ["edit_notebook"],
    "navigation": ["symbols", "references", "definition"],
    "files": ["delete", "rename", "open"],
}
CHAT_TOOL_GROUPS = ["web", "browser", "computer", "system", "interaction", "git", "wiki", "media"]


def catalog_tool_names() -> list[str]:
    data = json.loads((contract_dir() / "agent-tools.json").read_text(encoding="utf-8"))
    names: list[str] = []
    for row in data:
        name = ((row or {}).get("function") or {}).get("name")
        if name:
            names.append(str(name))
    return names


def agent_tool_groups(configured: Iterable[str] | None, *, agent_build: bool) -> list[str]:
    groups = []
    seen: set[str] = set()
    for raw in configured or []:
        group = str(raw).strip()
        if group and group not in seen:
            seen.add(group)
            groups.append(group)
    if not agent_build:
        return groups
    if not groups:
        return ["browser", "web"]
    return groups


def read_pref_tool_groups() -> list[str]:
    path = prefs_file()
    if not path.is_file():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    groups = None
    if isinstance(data, dict):
        groups = data.get("codeforge.ai.toolGroups")
        if not isinstance(groups, list):
            groups = data.get("toolGroups")
    if not isinstance(groups, list):
        return []
    return [str(g).strip() for g in groups if str(g).strip()]


def include_history_search(workspace: str | None) -> bool:
    try:
        return count_sessions(workspace) > 1
    except Exception:
        return False


def mutation_surface(weak: bool, model: str = "", *, run_agent: bool = False) -> str:
    ident = (model or "").lower()
    if "gpt-" in ident and "oss" not in ident and "gpt-4" not in ident:
        return "patch-only"
    if run_agent and not weak:
        # Node runAgent forces edit-write even on the strong class.
        return "edit-write"
    if not weak:
        return "edit-write-patch"
    return "edit-write"


def announced_tool_names(
    *,
    mode: str,
    workspace: str | None,
    weak: bool,
    tool_groups: list[str] | None,
    mcp_available: bool,
    chat_session: bool,
    model: str = "",
) -> set[str]:
    all_names = catalog_tool_names()
    agent_build = mode == "agent"
    if mode == "ask":
        names = set(ASK_ALLOWED)
        if mcp_available:
            names.add("mcp_call")
    elif mode == "explore":
        names = set(EXPLORE_ALLOWED)
        if mcp_available:
            names.add("mcp_call")
    elif mode == "plan":
        names = set(PLAN_ALLOWED)
        if mcp_available:
            names.add("mcp_call")
    else:
        configured = tool_groups if tool_groups is not None else (
            CHAT_TOOL_GROUPS if chat_session else read_pref_tool_groups()
        )
        groups = agent_tool_groups(configured, agent_build=agent_build)
        extras: list[str] = []
        for group in groups:
            extras.extend(TOOL_GROUPS.get(group, []))
        if mcp_available:
            extras.append("mcp_call")
        names = set(CORE) | set(extras)
    names &= set(all_names)
    if weak:
        names.discard("delegate_task")
    surface = mutation_surface(weak, model, run_agent=not chat_session)
    if surface == "edit-write":
        names.discard("apply_patch")
    if surface == "patch-only":
        names.discard("edit")
        names.discard("write")
    if "search_history" in names and not include_history_search(workspace):
        names.discard("search_history")
    return names


def filter_tool_schemas(tools: list[dict[str, Any]], names: set[str]) -> list[dict[str, Any]]:
    out = []
    for tool in tools:
        name = ((tool.get("function") or {}).get("name"))
        if name in names:
            out.append(tool)
    return out


def apply_mutation_descriptions(tools: list[dict[str, Any]], weak: bool) -> list[dict[str, Any]]:
    catalog = {
        ((row.get("function") or {}).get("name")): (row.get("function") or {}).get("description")
        for row in json.loads((contract_dir() / "agent-tools.json").read_text(encoding="utf-8"))
    }
    out = []
    for tool in tools:
        fn = dict(tool.get("function") or {})
        name = fn.get("name")
        if name in {"edit", "write", "apply_patch", "shell", "read"} and catalog.get(name):
            fn["description"] = catalog[name]
        out.append({**tool, "function": fn})
    void = weak
    del void
    return out
