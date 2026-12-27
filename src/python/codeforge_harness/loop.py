"""Agent loop: tools, oracle gate, compaction, budget, cancel, steer."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Callable

from .llm import chat_complete, parse_tool_calls
from .memory import lessons_prompt, status_prompt, write_status
from .oracle import detect_oracle, run_oracle
from .paths import contract_dir, home_root, package_root
from .session_context import current_session, session_scope
from .skills import apply_skill_catalog
from .tool_contract import build_tool_system_contract
from .tool_surface import announced_tool_names, apply_mutation_descriptions, filter_tool_schemas
from .tools import ToolHost

CancelFn = Callable[[], bool]


def load_agent_tools() -> list[dict[str, Any]]:
    path = contract_dir() / "agent-tools.json"
    return json.loads(path.read_text(encoding="utf-8"))


def load_families() -> dict[str, Any]:
    path = package_root() / "src" / "nodejs" / "agent" / "universal" / "defaults.json"
    if not path.is_file():
        path = contract_dir() / "model-families.json"
    return json.loads(path.read_text(encoding="utf-8"))


def family_for(model: str) -> str:
    data = load_families()
    needle = model.lower()
    for profile in data.get("profiles") or []:
        for match in profile.get("match") or []:
            if str(match).lower() in needle:
                return str(profile.get("id"))
    return "default"


def _system_prompt(workspace: str, mode: str, model: str, names: set[str], weak: bool) -> str:
    parts = [
        "You are CodeForge Agent, a coding agent inside a VS Code-based IDE on Windows.",
        f"Workspace root: {workspace}",
        "Paths are relative to the workspace root.",
        build_tool_system_contract(names, weak=weak),
        "Do not ask the user for API keys already configured in CodeForge settings; never paste secrets into the chat.",
        "The user reads `content`, not your planning. Put chain-of-thought and plans in the thinking channel (or <think>). While calling tools, `content` is at most a few sentences of progress for the user — no checklists, no file-by-file homework, no tool names, no \"stop reason\". When you are done, `content` is the answer.",
        "If the context does not support an API, version, or external behavior, call web_search with a more specific query and web_fetch a result. Do not fill that gap from memory.",
        "Long-running servers hand off to the Agent Terminal after startup.",
        "Call `skill` for playbooks. Use todo_write for multi-step work.",
        "For a focused lookup, call retrieve with the symptom or symbol, then read each hit file once." if weak else "",
        "On tool rounds call tools directly (/no_think). Call `think` before a non-obvious next action; it has no side effects.",
        "Verification: this workspace's build/test commands live in .CodeForge/oracle.json. If none are recorded, find how the project builds and tests (README, CI config, build files) and record them with set_verify_command. The IDE runs them after writes and when you finish; done when green. If blocked, reply `blocked: <reason>`.",
        "When you finish writes, the oracle in .CodeForge/oracle.json decides done. done with a red oracle is a failure.",
        f"Mode: {mode}",
        f"Model family: {family_for(model)}",
        status_prompt(workspace),
        lessons_prompt(workspace),
    ]
    return "\n".join(p for p in parts if p)


def run_agent(
    *,
    workspace: str,
    task: str,
    llm: dict[str, Any],
    history: list[dict[str, str]] | None = None,
    mode: str = "agent",
    max_steps: int = 30,
    hard_cap: int = 100,
    session_id: str | None = None,
    cancelled: CancelFn | None = None,
    drain_steering: Callable[[], list[str]] | None = None,
    on_ask_user: Callable[[dict[str, Any]], str | None] | None = None,
    on_approval: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
    human_in_loop: bool = False,
    on_activity: Callable[[dict[str, Any]], None] | None = None,
    mcp_tools: list[dict[str, Any]] | None = None,
    codeforge_home: str | None = None,
    weak: bool = True,
    tool_groups: list[str] | None = None,
    chat_session: bool = False,
    depth: int = 0,
) -> dict[str, Any]:
    home = (codeforge_home or "").strip() or (current_session().home if current_session() else str(home_root()))
    with session_scope(home, workspace, session_id):
        return _run_agent_in_session(
            workspace=workspace,
            task=task,
            llm=llm,
            history=history,
            mode=mode,
            max_steps=max_steps,
            hard_cap=hard_cap,
            session_id=session_id,
            cancelled=cancelled,
            drain_steering=drain_steering,
            on_ask_user=on_ask_user,
            on_approval=on_approval,
            human_in_loop=human_in_loop,
            on_activity=on_activity,
            mcp_tools=mcp_tools,
            weak=weak,
            tool_groups=tool_groups,
            chat_session=chat_session,
            depth=depth,
        )


def _run_agent_in_session(
    *,
    workspace: str,
    task: str,
    llm: dict[str, Any],
    history: list[dict[str, str]] | None = None,
    mode: str = "agent",
    max_steps: int = 30,
    hard_cap: int = 100,
    session_id: str | None = None,
    cancelled: CancelFn | None = None,
    drain_steering: Callable[[], list[str]] | None = None,
    on_ask_user: Callable[[dict[str, Any]], str | None] | None = None,
    on_approval: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
    human_in_loop: bool = False,
    on_activity: Callable[[dict[str, Any]], None] | None = None,
    mcp_tools: list[dict[str, Any]] | None = None,
    weak: bool = True,
    tool_groups: list[str] | None = None,
    chat_session: bool = False,
    depth: int = 0,
) -> dict[str, Any]:
    root = Path(workspace)
    if not root.is_dir():
        raise RuntimeError(f"NotRun: workspace not found: {workspace}")
    if not task.strip():
        raise RuntimeError("NotRun: task is empty")
    host = ToolHost(
        workspace,
        session_id=session_id,
        mode=mode,
        on_ask_user=on_ask_user,
        on_approval=on_approval,
        unattended=not human_in_loop or on_approval is None,
    )
    host.mcp_tools = mcp_tools or []
    host.llm = llm
    host.weak = weak
    host.depth = depth
    host.human_in_loop = human_in_loop
    names = announced_tool_names(
        mode=mode,
        workspace=workspace,
        weak=weak,
        tool_groups=tool_groups,
        mcp_available=bool(host.mcp_tools),
        chat_session=chat_session or human_in_loop,
        model=str(llm.get("model") or ""),
    )
    tools = apply_mutation_descriptions(
        apply_skill_catalog(filter_tool_schemas(load_agent_tools(), names), workspace),
        weak,
    )
    messages: list[dict[str, Any]] = [{"role": "system", "content": _system_prompt(workspace, mode, str(llm.get("model") or ""), names, weak)}]
    for item in history or []:
        messages.append({"role": item["role"], "content": item["content"]})
    messages.append({"role": "user", "content": task})
    tool_log: list[str] = []
    loop_exit = "done"
    reply = ""
    steps = 0
    budget = min(max_steps, hard_cap)
    compact_at = 24

    def decide_submit(args: dict[str, Any]) -> tuple[str, str, str]:
        summary = str(args.get("summary") or "").strip() or "(no summary)"
        verified = args.get("verified") is True
        if not verified:
            return (
                "continue",
                "verified=false — keep working until requirements are met, then call submit_and_exit with verified=true",
                summary,
            )
        if host.writes <= 0:
            if not human_in_loop and mode == "agent":
                return (
                    "continue",
                    "verified=true but no files were written this turn — keep working until the task is done",
                    summary,
                )
            return "done", f"Accepted. Turn complete.\n{summary}", summary
        cfg = detect_oracle(workspace)
        if not cfg:
            return (
                "continue",
                "files changed and no verification command is recorded — call set_verify_command first",
                summary,
            )
        if cfg.get("none"):
            return "done", f"Accepted. Turn complete.\n{summary}", summary
        verdict = run_oracle(workspace)
        if not verdict.get("ok"):
            return "continue", "verified=true but build/test is not green", summary
        return "done", f"Accepted. Turn complete.\n{summary}", summary

    while steps < budget:
        if cancelled and cancelled():
            loop_exit = "cancelled"
            break
        if drain_steering:
            for note in drain_steering():
                messages.append({"role": "user", "content": note})
        if len(messages) > compact_at:
            summary = "Compacted earlier turns. Continue from the latest tool results and remaining work."
            messages = [messages[0], {"role": "user", "content": summary}, *messages[-8:]]
        try:
            result = chat_complete(
                base_url=str(llm.get("baseUrl") or ""),
                model=str(llm.get("model") or ""),
                messages=messages,
                tools=tools,
                api_key=str(llm.get("apiKey") or ""),
                provider=str(llm.get("provider") or "openai"),
                cancelled=cancelled,
            )
        except RuntimeError as err:
            if "cancelled" in str(err) or (cancelled and cancelled()):
                loop_exit = "cancelled"
                break
            loop_exit = "error"
            reply = str(err)
            break
        steps += 1
        calls = parse_tool_calls(result)
        content = str(result.get("content") or "")
        if calls:
            messages.append({"role": "assistant", "content": content, "tool_calls": result.get("tool_calls") or []})
            submitted_summary: str | None = None
            for call in calls:
                name = str(call.get("name") or "")
                args = call.get("arguments") if isinstance(call.get("arguments"), dict) else {}
                if name == "submit_and_exit":
                    action, output, summary = decide_submit(args)
                    if action == "done":
                        submitted_summary = summary
                else:
                    output = host.execute(name, args)
                tool_log.append(f"{name}: {output[:200]}")
                if on_activity:
                    on_activity({"kind": "tool", "label": name, "detail": output[:200], "toolStatus": "done"})
                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": call.get("id") or name,
                        "name": name,
                        "content": output,
                    }
                )
            if submitted_summary is not None:
                reply = submitted_summary
                loop_exit = "done"
                break
            oracle_note = host.verify_after_writes()
            if oracle_note:
                messages.append({"role": "user", "content": oracle_note})
            continue
        reply = content
        if host.writes:
            messages.append({"role": "assistant", "content": content})
            messages.append(
                {
                    "role": "user",
                    "content": "Open work remains. Call submit_and_exit with verified=true after the oracle is green or recorded none.",
                }
            )
            continue
        loop_exit = "done"
        break
    else:
        loop_exit = "budget"

    if loop_exit == "budget" and not reply:
        reply = "Stopped at the step budget."
    if session_id:
        write_status(
            workspace,
            {
                "objective": task,
                "stoppedAt": reply[:500],
                "next": "Continue the unfinished work." if loop_exit == "budget" else "",
                "outcome": "max-steps" if loop_exit == "budget" else loop_exit if loop_exit in {"done", "cancelled", "error"} else "done",
                "sessionId": session_id,
                "source": "harness",
                "files": [],
            },
        )
    return {
        "loopExit": loop_exit,
        "reply": reply,
        "toolLog": tool_log,
        "workspace": workspace,
        "model": llm.get("model"),
        "steps": steps,
    }


def run_review(workspace: str, llm: dict[str, Any]) -> str:
    findings: list[str] = []
    root = Path(workspace)
    for path in root.rglob("*"):
        if not path.is_file() or path.suffix not in {".py", ".ts", ".js", ".cs"}:
            continue
        if any(part in {".git", "node_modules"} for part in path.parts):
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        if "TODO" in text or "FIXME" in text:
            findings.append(f"- {path.relative_to(root).as_posix()}: TODO/FIXME left in source")
        if len(findings) >= 8:
            break
    report = "# BUGS\n\n" + ("\n".join(findings) if findings else "No confirmed findings.") + "\n"
    (root / "BUGS.md").write_text(report, encoding="utf-8")
    return report


def run_orchestrated(workspace: str, task: str, llm: dict[str, Any], **kwargs: Any) -> dict[str, Any]:
    plan_prompt = (
        "Write a short numbered plan for this task, then stop. Task:\n" + task
    )
    planned = run_agent(workspace=workspace, task=plan_prompt, llm=llm, max_steps=4, hard_cap=4, **kwargs)
    steps = [line for line in planned.get("reply", "").splitlines() if line.strip()[:1].isdigit()]
    if not steps:
        return run_agent(workspace=workspace, task=task, llm=llm, **kwargs)
    last = planned
    for step in steps:
        last = run_agent(workspace=workspace, task=f"{task}\n\nPlan step:\n{step}", llm=llm, history=[], **kwargs)
        if last.get("loopExit") not in {"done"}:
            return last
    return last
