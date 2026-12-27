"""Native filesystem, shell, and core agent tools."""

from __future__ import annotations

import json
import os
import re
import subprocess
from pathlib import Path
from typing import Any, Callable

from .bg_shell import await_bg_shell, format_bg_start, start_bg_shell
from .browser import (
    browser_click,
    browser_hover,
    browser_key,
    browser_mouse,
    browser_navigate,
    browser_screenshot,
    browser_snapshot,
    browser_tabs,
    browser_type,
)
from .computer import (
    computer_click,
    computer_drag,
    computer_find_image,
    computer_hotkey,
    computer_key,
    computer_move,
    computer_ocr,
    computer_screenshot,
    computer_scroll,
    computer_type,
)
from .git_tools import (
    gh_pr_create,
    git_add,
    git_blame,
    git_commit,
    git_commit_msg,
    git_conflicts,
    git_diff,
    git_log,
    git_push,
    git_status,
)
from .intel import diagnostics, document_symbols, find_references, goto_definition, retrieve_snippets, workspace_symbols
from .mcp import call_mcp_tool
from .media_tools import canvas_write, generate_image, voice_status
from .memory import (
    project_wiki_add_fact,
    project_wiki_facts,
    project_wiki_list,
    project_wiki_read,
    project_wiki_search,
    project_wiki_write,
    record_lesson,
    wiki_read,
    wiki_write,
    write_status,
)
from .notebook_tool import edit_notebook
from .oracle import detect_oracle, run_oracle, write_oracle
from .sessions import SessionStore
from .skills import run_skill_tool
from .state_db import search_sessions
from .system_tools import (
    clipboard_tool,
    notify_user,
    package_tool,
    process_tool,
    registry_tool,
    run_elevated,
    scheduled_task_tool,
    service_tool,
    system_monitor,
    windows_account_tool,
)
from .mutation_guard import (
    apply_edit_preview,
    assertion_edit_refusal,
    existing_test_mutation_refusal,
    format_read,
    is_test_file_path,
    missing_assertions,
)
from .todo_store import format_todos, write_todos
from .web_tools import web_download, web_fetch, web_search

AskFn = Callable[[dict[str, Any]], str | None]
ApproveFn = Callable[[dict[str, Any]], dict[str, Any]]


class ToolHost:
    def __init__(
        self,
        workspace: str,
        *,
        session_id: str | None = None,
        mode: str = "agent",
        on_ask_user: AskFn | None = None,
        on_approval: ApproveFn | None = None,
        unattended: bool = True,
    ) -> None:
        self.workspace = Path(workspace).resolve()
        self.session_id = session_id
        self.mode = mode
        self.on_ask_user = on_ask_user
        self.on_approval = on_approval
        self.unattended = unattended
        self.read_this_turn: set[str] = set()
        self.writes = 0
        self.mcp_tools: list[dict[str, Any]] = []
        self.llm: dict[str, Any] | None = None
        self.weak = True
        self.depth = 0
        self.on_notify: Callable[[dict[str, Any]], None] | None = None
        self.human_in_loop = False
        self.created_this_run: set[str] = set()
        self.protect_existing_tests = True

    def resolve(self, rel: str) -> Path:
        raw = Path(rel)
        path = raw if raw.is_absolute() else (self.workspace / rel)
        resolved = path.resolve()
        try:
            resolved.relative_to(self.workspace)
        except ValueError as err:
            raise RuntimeError(f"path escapes workspace: {rel}") from err
        return resolved

    def execute(self, name: str, args: dict[str, Any]) -> str:
        mutating = {
            "write", "edit", "apply_patch", "delete", "rename", "shell", "dotnet",
            "git_add", "git_commit", "git_push", "gh_pr_create", "web_download",
            "edit_notebook", "generate_image", "canvas_write", "wiki_write", "wiki_fact",
        }
        if self.mode in {"ask", "explore"} and name in mutating:
            return f"NotRun: {name} is not available in {self.mode} mode"
        if self.mode == "plan" and name in {"delete", "shell", "dotnet", "git_commit", "git_push"}:
            return f"NotRun: {name} is not available in plan mode"
        if name in mutating and not self._approved(name, args):
            return f"NotRun: {name} was not approved"
        blocked = self._guard_mutation(name, args)
        if blocked:
            return blocked
        handler = getattr(self, f"tool_{name}", None)
        if handler is None:
            return f'Not run: there is no tool named {name}.'
        try:
            return str(handler(args))
        except Exception as err:  # noqa: BLE001 — tool errors go back to the model
            return f"Error: {err}"

    def _approved(self, name: str, args: dict[str, Any]) -> bool:
        if self.on_approval:
            decision = self.on_approval({"tool": name, "arguments": args, "risk": "medium", "reason": name})
            return bool(decision.get("approved"))
        if self.unattended:
            return True
        return False

    def _rel(self, raw: str) -> str:
        try:
            return self.resolve(raw).relative_to(self.workspace).as_posix()
        except Exception:
            return str(raw).replace("\\", "/")

    def _guard_mutation(self, name: str, args: dict[str, Any]) -> str | None:
        if name not in {"write", "edit", "apply_patch", "delete", "rename"}:
            return None
        rel = self._rel(str(args.get("path") or args.get("oldPath") or args.get("old_path") or ""))
        if not rel:
            return None
        existed = (self.workspace / rel).is_file()
        refusal = existing_test_mutation_refusal(
            enabled=self.protect_existing_tests,
            tool=name,
            path=rel,
            existed_at_turn_start=existed and rel not in self.created_this_run,
        )
        if refusal:
            return refusal
        if (
            self.protect_existing_tests
            and name in {"edit", "write"}
            and (is_test_file_path(rel) or is_test_file_path("/" + rel))
            and existed
            and rel not in self.created_this_run
        ):
            before = (self.workspace / rel).read_text(encoding="utf-8")
            after = (
                str(args.get("content") or "")
                if name == "write"
                else apply_edit_preview(
                    before,
                    str(args.get("old_string") or ""),
                    str(args.get("new_string") or ""),
                    bool(args.get("replace_all")),
                )
            )
            if after is not None:
                blocked = assertion_edit_refusal(rel, missing_assertions(before, after))
                if blocked:
                    return blocked
        return None

    def tool_read(self, args: dict[str, Any]) -> str:
        path = self.resolve(str(args.get("path") or ""))
        if not path.is_file():
            return f"Error: file not found: {args.get('path')}"
        text = path.read_text(encoding="utf-8", errors="replace")
        self.read_this_turn.add(str(path))
        start = args.get("startLine")
        limit = args.get("limit")
        return format_read(
            str(args.get("path") or path.relative_to(self.workspace).as_posix()),
            text,
            int(start) if start is not None else None,
            int(limit) if limit is not None else None,
        )

    def tool_write(self, args: dict[str, Any]) -> str:
        path = self.resolve(str(args.get("path") or ""))
        content = str(args.get("content") or "")
        if self.weak and path.is_file():
            existing = path.read_text(encoding="utf-8")
            existing_lines = existing.splitlines()
            if len(existing_lines) > 60 and _is_partial_rewrite(existing, content):
                return (
                    f"Not written: {args.get('path')} already has {len(existing_lines)} lines and most of them would stay the same. "
                    "Change the parts that differ with edit (old_string → new_string)."
                )
        path.parent.mkdir(parents=True, exist_ok=True)
        existed = path.is_file()
        path.write_text(content, encoding="utf-8")
        self.writes += 1
        rel = path.relative_to(self.workspace).as_posix()
        if not existed:
            self.created_this_run.add(rel)
        return f"Wrote {rel} ({len(content)} chars)"

    def tool_edit(self, args: dict[str, Any]) -> str:
        path = self.resolve(str(args.get("path") or ""))
        if str(path) not in self.read_this_turn:
            if path.is_file():
                preview = self.tool_read({"path": str(args.get("path"))})
                return (
                    "Not run: you must copy old_string from the file. Current contents (now marked as read this turn):\n"
                    + preview
                )
            return f"Error: file not found: {args.get('path')}"
        old = str(args.get("old_string") or "")
        new = str(args.get("new_string") or "")
        if not old:
            return "old_string is empty. To create a file use write; to change one, copy the exact text to replace."
        text = path.read_text(encoding="utf-8")
        count = text.count(old)
        if count == 0:
            return (
                'old_string was not found in the file. Copy old_string from the numbered lines below (drop the "N|" prefix) and call edit again.\n'
                + self.tool_read({"path": str(args.get("path"))})
            )
        if count > 1 and not args.get("replace_all"):
            return f"old_string matches {count} places. Add surrounding lines to make it unique, or set replace_all=true."
        path.write_text(text.replace(old, new) if args.get("replace_all") else text.replace(old, new, 1), encoding="utf-8")
        self.writes += 1
        return f"Edited {args.get('path')}"

    def tool_apply_patch(self, args: dict[str, Any]) -> str:
        patch = str(args.get("patch") or args.get("input") or "")
        if not patch.strip():
            return "Error: patch is empty"
        current_file: Path | None = None
        buf: list[str] = []
        applied = 0
        for line in patch.splitlines():
            if line.startswith("+++ "):
                rel = line[4:].strip()
                if rel.startswith("b/"):
                    rel = rel[2:]
                current_file = self.resolve(rel)
                buf = current_file.read_text(encoding="utf-8").splitlines() if current_file.is_file() else []
            elif line.startswith("+") and not line.startswith("+++"):
                buf.append(line[1:])
            elif line.startswith("-") and not line.startswith("---"):
                target = line[1:]
                if target in buf:
                    buf.remove(target)
            elif line.startswith("@@") or line.startswith("---") or line.startswith("diff "):
                continue
            elif current_file is not None and line.startswith(" "):
                continue
            if current_file is not None and line.startswith("+") and not line.startswith("+++"):
                applied += 1
        if current_file is None:
            # Fallback: treat as write when path+content provided
            if args.get("path") and args.get("content") is not None:
                return self.tool_write(args)
            return "Error: apply_patch could not find a target file"
        current_file.parent.mkdir(parents=True, exist_ok=True)
        current_file.write_text("\n".join(buf) + ("\n" if buf else ""), encoding="utf-8")
        self.writes += 1
        return f"Patched {current_file.relative_to(self.workspace).as_posix()} ({applied} added lines)"

    def tool_list(self, args: dict[str, Any]) -> str:
        rel = str(args.get("path") or ".")
        path = self.resolve(rel)
        if not path.is_dir():
            return f"Error: not a directory: {rel}"
        names = []
        for name in sorted(os.listdir(path)):
            child = path / name
            names.append(f"{name}/" if child.is_dir() else name)
        return "\n".join(names)

    def tool_search(self, args: dict[str, Any]) -> str:
        pattern = str(args.get("pattern") or args.get("query") or "")
        if not pattern:
            return "Error: pattern is required"
        hits: list[str] = []
        rx = re.compile(pattern)
        for file in self.workspace.rglob("*"):
            if not file.is_file():
                continue
            if any(part in {".git", "node_modules", ".CodeForge"} for part in file.parts):
                continue
            try:
                text = file.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            for i, line in enumerate(text.splitlines(), 1):
                if rx.search(line):
                    rel = file.relative_to(self.workspace).as_posix()
                    hits.append(f"{rel}:{i}:{line}")
                    if len(hits) >= 50:
                        return "\n".join(hits)
        return "\n".join(hits) if hits else "No matches"

    def tool_retrieve(self, args: dict[str, Any]) -> str:
        query = str(args.get("query") or args.get("pattern") or "")
        k = int(args.get("k") or 6)
        return retrieve_snippets(self.workspace, query, k)

    def tool_shell(self, args: dict[str, Any]) -> str:
        command = str(args.get("command") or "").strip()
        if not command:
            return "Error: command is required"
        want_bg = args.get("background") is True or args.get("block_until_ms") == 0
        if want_bg:
            job = start_bg_shell(command, str(self.workspace))
            return format_bg_start(job)
        proc = subprocess.run(
            command,
            cwd=self.workspace,
            shell=True,
            capture_output=True,
            text=True,
            timeout=int(args.get("timeout") or 120),
        )
        output = (proc.stdout or "") + (proc.stderr or "")
        result = f"exit {proc.returncode}\n{output}"
        if proc.returncode != 0:
            record_lesson(
                str(self.workspace),
                lesson_id="shell.nonzero-exit",
                title="Shell command failed",
                pattern=command,
                advice="Read the command output, fix the cause, and retry a corrected command.",
                evidence=result[:500],
            )
        return result

    def tool_set_verify_command(self, args: dict[str, Any]) -> str:
        none = args.get("none")
        command = args.get("command") or args.get("commands")
        if none:
            write_oracle(str(self.workspace), none=str(none))
            return f"Oracle set to none: {none}"
        commands = command if isinstance(command, list) else [str(command or "").strip()]
        commands = [c for c in commands if c]
        if not commands:
            return "NotRun: set_verify_command needs command or none+reason"
        write_oracle(str(self.workspace), commands=commands)
        result = run_oracle(str(self.workspace))
        return json.dumps(result)

    def tool_update_status(self, args: dict[str, Any]) -> str:
        write_status(str(self.workspace), {**args, "sessionId": self.session_id, "source": "model"})
        return "Status updated"

    def tool_ask_user(self, args: dict[str, Any]) -> str:
        question = str(args.get("question") or "").strip()
        if not question:
            return "Error: question is required"
        if not self.on_ask_user:
            return "NotRun: ask_user needs an onAskUser host callback."
        answer = self.on_ask_user({"question": question, "options": args.get("options")})
        if not answer:
            return "The user dismissed the question without answering."
        return f"User answered: {answer}"

    def tool_wiki_write(self, args: dict[str, Any]) -> str:
        page_id = str(args.get("id") or "page")
        title = str(args.get("title") or "page")
        content = str(args.get("content") or "")
        project_wiki_write(str(self.workspace), page_id, title, content)
        if self.session_id:
            wiki_write(self.session_id, page_id, title, content)
        return f"Saved wiki document {page_id} ({title})"

    def tool_wiki_read(self, args: dict[str, Any]) -> str:
        page_id = str(args.get("id") or "")
        if not page_id:
            ids = project_wiki_list(str(self.workspace))
            return "\n".join(f"- {i}" for i in ids) if ids else "No project wiki documents yet. Use wiki_write to create one."
        text = project_wiki_read(str(self.workspace), page_id)
        if text:
            return text
        if self.session_id:
            session_text = wiki_read(self.session_id, page_id)
            if not session_text.startswith("NotRun:"):
                return session_text
        return f"Wiki document not found: {page_id}"

    def tool_delete(self, args: dict[str, Any]) -> str:
        path = self.resolve(str(args.get("path") or ""))
        if path.is_file():
            path.unlink()
            self.writes += 1
            return f"Deleted {args.get('path')}"
        return f"Error: file not found: {args.get('path')}"

    def tool_mcp_call(self, args: dict[str, Any]) -> str:
        name = str(args.get("tool") or args.get("name") or "")
        arguments = args.get("arguments") if isinstance(args.get("arguments"), dict) else {}
        return call_mcp_tool(name, arguments, self.mcp_tools)

    def tool_skill(self, args: dict[str, Any]) -> str:
        return run_skill_tool(args, str(self.workspace))

    def tool_rename(self, args: dict[str, Any]) -> str:
        old = self.resolve(str(args.get("oldPath") or args.get("path") or ""))
        new = self.resolve(str(args.get("newPath") or ""))
        if not old.exists():
            return f"Error: file not found: {args.get('oldPath')}"
        new.parent.mkdir(parents=True, exist_ok=True)
        old.rename(new)
        self.writes += 1
        return f"Renamed {args.get('oldPath')} -> {args.get('newPath')}"

    def tool_open(self, args: dict[str, Any]) -> str:
        path = self.resolve(str(args.get("path") or ""))
        if not path.is_file():
            return f"Error: file not found: {args.get('path')}"
        self.read_this_turn.add(str(path))
        return f"Opened {args.get('path')}"

    def tool_dotnet(self, args: dict[str, Any]) -> str:
        built = _dotnet_command(args)
        if built.startswith("Error:"):
            return built
        return self.tool_shell({"command": built})

    def tool_await_shell(self, args: dict[str, Any]) -> str:
        return await_bg_shell(
            str(args.get("id") or ""),
            pattern=str(args.get("pattern")) if args.get("pattern") else None,
            block_until_ms=int(args["block_until_ms"]) if args.get("block_until_ms") is not None else None,
        )

    def tool_search_history(self, args: dict[str, Any]) -> str:
        query = str(args.get("query") or "").strip()
        if not query:
            return "Error: query is required."
        limit = min(20, max(1, int(args.get("limit") or 8)))
        try:
            hits = search_sessions(query, str(self.workspace), limit)
        except Exception as err:  # noqa: BLE001
            return f"Error: history search failed: {err}"
        if not hits:
            return f'No chats matched "{query}".'
        return "\n\n".join(
            f"session: {hit['sessionId']}\ntitle: {hit['title']}\ndate: {hit['updatedAt']}" for hit in hits
        )

    def tool_todo_write(self, args: dict[str, Any]) -> str:
        rows = args.get("todos") if isinstance(args.get("todos"), list) else []
        write_todos(self.session_id, rows, merge=args.get("merge") is not False)
        return f"Todos updated ({len(rows)}):\n{format_todos(self.session_id)}"

    def tool_think(self, args: dict[str, Any]) -> str:
        thought = str(args.get("thought") or "").strip()
        if thought:
            return f"Thought recorded ({len(thought)} chars). Continue with the next tool action."
        return "Thought recorded. Continue with the next tool action."

    def tool_wiki_search(self, args: dict[str, Any]) -> str:
        hits = project_wiki_search(str(self.workspace), str(args.get("query") or ""))
        return "\n\n".join(f"## {ident}\n{text}" for ident, text in hits) if hits else "No wiki matches."

    def tool_wiki_fact(self, args: dict[str, Any]) -> str:
        key = str(args.get("key") or "").strip()
        value = str(args.get("value") or "").strip()
        if not key or not value:
            return "Error: key and value are required"
        fact_id = project_wiki_add_fact(str(self.workspace), key, value, str(args.get("reason") or "") or None)
        return f"Fact recorded: {key} = {value} ({fact_id})"

    def tool_wiki_facts(self, _args: dict[str, Any]) -> str:
        facts = project_wiki_facts(str(self.workspace))
        return "\n".join(f"- {row.get('key')}: {row.get('value')}" for row in facts) if facts else "No current facts."

    def tool_git_status(self, _args: dict[str, Any]) -> str:
        return git_status(self.workspace)

    def tool_git_diff(self, args: dict[str, Any]) -> str:
        return git_diff(self.workspace, str(args.get("path")) if args.get("path") else None)

    def tool_git_log(self, args: dict[str, Any]) -> str:
        return git_log(self.workspace, int(args.get("count") or 10))

    def tool_git_commit_msg(self, _args: dict[str, Any]) -> str:
        return git_commit_msg(self.workspace)

    def tool_git_blame(self, args: dict[str, Any]) -> str:
        return git_blame(
            self.workspace,
            str(args.get("path") or ""),
            int(args["startLine"]) if args.get("startLine") is not None else None,
            int(args["endLine"]) if args.get("endLine") is not None else None,
        )

    def tool_git_conflicts(self, args: dict[str, Any]) -> str:
        return git_conflicts(self.workspace, str(args.get("path")) if args.get("path") else None)

    def tool_git_add(self, args: dict[str, Any]) -> str:
        paths = [str(p) for p in args.get("paths")] if isinstance(args.get("paths"), list) else None
        return git_add(self.workspace, paths)

    def tool_git_commit(self, args: dict[str, Any]) -> str:
        return git_commit(self.workspace, str(args.get("message") or ""))

    def tool_git_push(self, args: dict[str, Any]) -> str:
        return git_push(
            self.workspace,
            set_upstream=args.get("set_upstream") is True,
            remote=str(args.get("remote")) if args.get("remote") else None,
            branch=str(args.get("branch")) if args.get("branch") else None,
        )

    def tool_gh_pr_create(self, args: dict[str, Any]) -> str:
        return gh_pr_create(self.workspace, args)

    def tool_diagnostics(self, args: dict[str, Any]) -> str:
        return diagnostics(self.workspace, str(args.get("path")) if args.get("path") else None)

    def tool_symbols(self, args: dict[str, Any]) -> str:
        if args.get("query"):
            return workspace_symbols(self.workspace, str(args.get("query")))
        if args.get("path"):
            return document_symbols(self.workspace, str(args.get("path")))
        return "Provide path or query"

    def tool_references(self, args: dict[str, Any]) -> str:
        return find_references(
            self.workspace,
            str(args.get("path") or ""),
            int(args.get("line") or 1),
            int(args.get("character") or 0),
        )

    def tool_definition(self, args: dict[str, Any]) -> str:
        return goto_definition(
            self.workspace,
            str(args.get("path") or ""),
            int(args.get("line") or 1),
            int(args.get("character") or 0),
        )

    def tool_web_search(self, args: dict[str, Any]) -> str:
        return web_search(str(args.get("query") or ""), int(args.get("max_results") or 8))

    def tool_web_fetch(self, args: dict[str, Any]) -> str:
        return web_fetch(str(args.get("url") or ""), int(args.get("max_chars") or 40_000))

    def tool_web_download(self, args: dict[str, Any]) -> str:
        return web_download(
            self.workspace,
            str(args.get("url") or ""),
            str(args.get("path") or ""),
            max_mb=float(args["max_mb"]) if args.get("max_mb") is not None else None,
            overwrite=args.get("overwrite") is True,
        )

    def tool_edit_notebook(self, args: dict[str, Any]) -> str:
        result = edit_notebook(
            self.workspace,
            str(args.get("path") or ""),
            int(args.get("cell_index") or 0),
            str(args.get("new_source") or ""),
            str(args.get("cell_language")) if args.get("cell_language") else None,
            args.get("is_new_cell") is True,
        )
        if not result.startswith("Error:"):
            self.writes += 1
        return result

    def tool_generate_image(self, args: dict[str, Any]) -> str:
        result = generate_image(self.workspace, str(args.get("prompt") or ""), str(args.get("filename")) if args.get("filename") else None)
        if result.startswith("Image saved"):
            self.writes += 1
        return result

    def tool_canvas_write(self, args: dict[str, Any]) -> str:
        result = canvas_write(
            self.workspace,
            str(args.get("id") or "canvas"),
            str(args.get("title") or "Canvas"),
            str(args.get("content") or ""),
            "html" if args.get("format") == "html" else "md",
        )
        if result.startswith("Canvas written"):
            self.writes += 1
        return result

    def tool_voice_status(self, _args: dict[str, Any]) -> str:
        return voice_status()

    def tool_create_goal(self, args: dict[str, Any]) -> str:
        text = str(args.get("text") or "").strip()
        if not text:
            return "Error: create_goal needs text."
        if not self.session_id:
            return "Error: create_goal needs an open chat session."
        SessionStore().set_goal(self.session_id, text)
        return f"Goal set: {text}"

    def tool_update_goal(self, args: dict[str, Any]) -> str:
        action = str(args.get("action") or "").strip().lower()
        if not self.session_id:
            return "Error: update_goal needs an open chat session."
        store = SessionStore()
        if action == "done":
            store.complete_goal(self.session_id)
            return "Goal marked done."
        text = str(args.get("text") or "").strip()
        if text:
            store.set_goal(self.session_id, text)
            return f"Goal updated: {text}"
        return "Error: update_goal needs action=done or text."

    def tool_rename_chat(self, args: dict[str, Any]) -> str:
        title = str(args.get("title") or "").strip()
        if not title:
            return "Error: title is required"
        if not self.session_id:
            return "Error: rename_chat needs an open chat session."
        SessionStore().rename(self.session_id, title)
        return f"Chat renamed to: {title}"

    def tool_delegate_task(self, args: dict[str, Any]) -> str:
        if self.depth >= 1:
            return "Error: max subagent depth reached"
        if not self.llm:
            return "NotRun: delegate_task needs an LLM on this run"
        from .loop import run_agent

        mode = str(args.get("mode") or "explore").lower()
        task = str(args.get("task") or "").strip()
        if not task:
            return "Error: task is required"
        child_mode = "explore" if mode in {"explore", "bugbot", "security-review"} else "plan" if mode == "plan" else "agent"
        result = run_agent(
            workspace=str(self.workspace),
            task=task,
            llm=self.llm,
            mode=child_mode,
            max_steps=8 if child_mode == "explore" else 12,
            hard_cap=16,
            session_id=None,
            human_in_loop=False,
            mcp_tools=self.mcp_tools,
            weak=self.weak,
            depth=self.depth + 1,
        )
        reply = str(result.get("reply") or "")
        tools = len(result.get("toolLog") or [])
        return f"Subagent report ({tools} tools, exit {result.get('loopExit')}):\n{reply}"

    def tool_browser_navigate(self, args: dict[str, Any]) -> str:
        return browser_navigate(args)

    def tool_browser_snapshot(self, args: dict[str, Any]) -> str:
        return browser_snapshot(args)

    def tool_browser_click(self, args: dict[str, Any]) -> str:
        return browser_click(args)

    def tool_browser_type(self, args: dict[str, Any]) -> str:
        return browser_type(args)

    def tool_browser_screenshot(self, args: dict[str, Any]) -> str:
        return browser_screenshot(args)

    def tool_browser_hover(self, args: dict[str, Any]) -> str:
        return browser_hover(args)

    def tool_browser_key(self, args: dict[str, Any]) -> str:
        return browser_key(args)

    def tool_browser_mouse(self, args: dict[str, Any]) -> str:
        return browser_mouse(args)

    def tool_browser_tabs(self, args: dict[str, Any]) -> str:
        return browser_tabs(args)

    def tool_computer_screenshot(self, args: dict[str, Any]) -> str:
        return computer_screenshot(args)

    def tool_computer_click(self, args: dict[str, Any]) -> str:
        return computer_click(args)

    def tool_computer_drag(self, args: dict[str, Any]) -> str:
        return computer_drag(args)

    def tool_computer_hotkey(self, args: dict[str, Any]) -> str:
        return computer_hotkey(args)

    def tool_computer_find_image(self, args: dict[str, Any]) -> str:
        path = str(args.get("path") or "")
        resolved = str(self.resolve(path)) if path else ""
        return computer_find_image({**args, "path": resolved})

    def tool_computer_ocr(self, args: dict[str, Any]) -> str:
        return computer_ocr(args)

    def tool_computer_move(self, args: dict[str, Any]) -> str:
        return computer_move(args)

    def tool_computer_type(self, args: dict[str, Any]) -> str:
        return computer_type(args)

    def tool_computer_key(self, args: dict[str, Any]) -> str:
        return computer_key(args)

    def tool_computer_scroll(self, args: dict[str, Any]) -> str:
        return computer_scroll(args)

    def tool_process(self, args: dict[str, Any]) -> str:
        return process_tool(args)

    def tool_system_monitor(self, args: dict[str, Any]) -> str:
        return system_monitor(args)

    def tool_clipboard(self, args: dict[str, Any]) -> str:
        return clipboard_tool(args)

    def tool_notify_user(self, args: dict[str, Any]) -> str:
        return notify_user(args, self.on_notify)

    def tool_registry(self, args: dict[str, Any]) -> str:
        return registry_tool(args)

    def tool_service(self, args: dict[str, Any]) -> str:
        return service_tool(args)

    def tool_scheduled_task(self, args: dict[str, Any]) -> str:
        return scheduled_task_tool(args)

    def tool_package(self, args: dict[str, Any]) -> str:
        return package_tool(args)

    def tool_windows_account(self, args: dict[str, Any]) -> str:
        return windows_account_tool(args)

    def tool_run_elevated(self, args: dict[str, Any]) -> str:
        return run_elevated(args, self.workspace)

    def tool_submit_and_exit(self, args: dict[str, Any]) -> str:
        return json.dumps(args)

    def verify_after_writes(self) -> str | None:
        if self.writes <= 0:
            return None
        cfg = detect_oracle(str(self.workspace))
        if not cfg:
            return None
        result = run_oracle(str(self.workspace))
        if result.get("ok"):
            return f"Oracle green: {', '.join(result.get('commands') or [])}"
        return f"Oracle red:\n{result.get('output')}"


def _is_partial_rewrite(old_text: str, new_text: str) -> bool:
    def norm(text: str) -> list[str]:
        return [line.strip() for line in text.splitlines() if len(line.strip()) > 2]

    old_lines = norm(old_text)
    if not old_lines:
        return False
    new_set = set(norm(new_text))
    kept = sum(1 for line in old_lines if line in new_set)
    return kept / len(old_lines) >= 0.5


def _dotnet_command(args: dict[str, Any]) -> str:
    action = str(args.get("action") or "")
    project = str(args.get("project") or "")
    if action == "new":
        template = str(args.get("template") or "").strip()
        if not template:
            return "Error: dotnet new needs template (e.g. classlib, xunit, console, webapi, sln)."
        parts = ["dotnet new", template]
        if args.get("name"):
            parts.extend(["-n", str(args.get("name"))])
        if args.get("output"):
            parts.extend(["-o", str(args.get("output"))])
        if args.get("framework"):
            parts.extend(["-f", str(args.get("framework"))])
        return " ".join(parts)
    if action == "sln_add":
        if not args.get("solution") or not project:
            return "Error: sln_add needs solution and project paths."
        return f"dotnet sln {args.get('solution')} add {project}"
    if action == "add_reference":
        if not project or not args.get("reference"):
            return "Error: add_reference needs project and reference (.csproj paths)."
        return f"dotnet add {project} reference {args.get('reference')}"
    if action == "add_package":
        if not project or not args.get("package"):
            return "Error: add_package needs project and package."
        version = f" --version {args.get('version')}" if args.get("version") else ""
        return f"dotnet add {project} package {args.get('package')}{version}"
    if action == "build":
        return f"dotnet build{(' ' + project) if project else ''} -nologo -v q"
    if action == "test":
        filt = f" --filter {args.get('filter')}" if args.get("filter") else ""
        return f"dotnet test{(' ' + project) if project else ''} -nologo -v q{filt}"
    return f'Error: Unknown dotnet action "{action}". Use one of: new, sln_add, add_reference, add_package, build, test.'
