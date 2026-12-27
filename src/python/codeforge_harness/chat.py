"""Headless ChatSession for the Python SDK."""

from __future__ import annotations

import subprocess
import threading
from pathlib import Path
from typing import Any, Callable

from .attachments import compose_user_turn
from .loop import run_agent, run_orchestrated, run_review
from .mcp import connect_settings_mcp
from .paths import catalog_home, ensure_home_layout
from .session_context import session_scope
from .sessions import SessionStore
from .settings import Settings
from .slash import format_slash_help, parse_slash_input

CONTINUE_TURN_PROMPT = (
    "Continue the unfinished work from the previous turn. Pick up from the last tool results and remaining plan items."
)


class ChatSession:
    def __init__(
        self,
        workspace: str,
        *,
        llm: dict[str, Any] | None = None,
        codeforge_home: str | None = None,
        session_id: str | None = None,
        mode: str = "agent",
        connect_mcp: bool = True,
        max_steps: int = 30,
        hard_cap: int = 100,
        on_approval: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
        on_ask_user: Callable[[dict[str, Any]], str | None] | None = None,
        on_notify: Callable[[dict[str, Any]], None] | None = None,
        on_activity: Callable[[dict[str, Any]], None] | None = None,
        on_streaming_text: Callable[[str], None] | None = None,
        on_loop_exit: Callable[[str], None] | None = None,
    ) -> None:
        self.workspace = str(Path(workspace).resolve())
        self.home = codeforge_home or str(catalog_home())
        self.llm = llm
        self.mode = mode
        self.connect_mcp = connect_mcp
        self.max_steps = max_steps
        self.hard_cap = hard_cap
        self.session_id = session_id or ""
        self.on_approval = on_approval
        self.on_ask_user = on_ask_user
        self.on_notify = on_notify
        self.on_activity = on_activity
        self.on_streaming_text = on_streaming_text
        self.on_loop_exit = on_loop_exit
        self.settings = Settings()
        self.store = SessionStore()
        self._cancel = threading.Event()
        self._steer: list[str] = []
        self._followups: list[str] = []
        self._running = False
        self.last_exit = "done"
        self.mcp_tools: list[dict[str, Any]] = []
        self._loop_timer: threading.Timer | None = None

    @property
    def continue_available(self) -> bool:
        return self.last_exit == "budget"

    def _scope(self):
        return session_scope(self.home, self.workspace, self.session_id or None)

    def open(self) -> dict[str, Any]:
        with self._scope() as ctx:
            session = self._open_in_session()
            ctx.session_id = self.session_id
            return session

    def _open_in_session(self) -> dict[str, Any]:
        if not Path(self.workspace).is_dir():
            raise RuntimeError(f"NotRun: workspace not found: {self.workspace}")
        ensure_home_layout()
        self.settings.open()
        if self.llm is None:
            active = self.settings.active_llm()
            server = active["server"]
            self.llm = {
                "baseUrl": server.get("baseUrl"),
                "model": active["model"],
                "apiKey": active["apiKey"],
                "provider": server.get("kind") or "openai",
                "serverId": server.get("id"),
            }
        if self.connect_mcp:
            self.mcp_tools = connect_settings_mcp(self.settings.mcp_servers())
        if self.session_id:
            session = self.store.ensure(
                self.session_id,
                task="chat",
                model=self.llm.get("model"),
                server=self.llm.get("serverId"),
                mode=self.mode,
                workspace=self.workspace,
            )
        else:
            session = self.store.create(
                task="chat",
                model=self.llm.get("model"),
                server=self.llm.get("serverId"),
                mode=self.mode,
                workspace=self.workspace,
            )
            self.session_id = session["id"]
        return session

    def list_sessions(self) -> list[dict[str, Any]]:
        with self._scope():
            return self.store.list()

    def rename(self, title: str) -> None:
        with self._scope():
            self.store.rename(self.session_id, title)

    def set_mode(self, mode: str) -> None:
        with self._scope():
            self.mode = mode
            self.store.update_mode(self.session_id, mode)

    def steer(self, note: str) -> None:
        if note.strip():
            self._steer.append(note.strip())

    def cancel(self) -> None:
        self._cancel.set()

    def close(self) -> None:
        if self._loop_timer:
            self._loop_timer.cancel()
            self._loop_timer = None
        self.cancel()

    def continue_turn(self) -> dict[str, Any]:
        if self.last_exit != "budget":
            raise RuntimeError("NotRun: continue is only available after a budget exit")
        return self.send(CONTINUE_TURN_PROMPT)

    def send(self, text: str, attachments: list[str] | None = None) -> dict[str, Any]:
        with self._scope() as ctx:
            result = self._send_in_session(text, attachments)
            ctx.session_id = self.session_id
            return result

    def _send_in_session(self, text: str, attachments: list[str] | None = None) -> dict[str, Any]:
        if not self.session_id:
            self._open_in_session()
        parsed = parse_slash_input(text)
        if parsed:
            handled = self._slash(parsed[0], parsed[1])
            if handled is not None:
                return handled
        if self._running:
            self._followups.append(text)
            return {
                "reply": "Queued until the current turn finishes.",
                "loopExit": "done",
                "sessionId": self.session_id,
                "continueAvailable": False,
            }
        return self._run_turn(text, attachments)

    def _history(self) -> list[dict[str, str]]:
        session = self.store.get(self.session_id) or {"messages": []}
        out = []
        for msg in session.get("messages") or []:
            out.append({"role": msg["role"], "content": msg.get("llmContent") or msg["content"]})
        return out

    def _run_turn(self, text: str, attachments: list[str] | None) -> dict[str, Any]:
        bubble, llm_content = compose_user_turn(self.workspace, text, attachments)
        history = self._history()
        self.store.append_message(self.session_id, "user", bubble, llm_content)
        self._running = True
        self._cancel.clear()
        assert self.llm is not None

        def drain() -> list[str]:
            notes = list(self._steer)
            self._steer.clear()
            return notes

        try:
            result = run_agent(
                workspace=self.workspace,
                task=llm_content,
                llm=self.llm,
                history=history,
                mode=self.mode,
                max_steps=self.max_steps,
                hard_cap=self.hard_cap,
                session_id=self.session_id,
                cancelled=self._cancel.is_set,
                drain_steering=drain,
                on_ask_user=self.on_ask_user,
                on_approval=self.on_approval,
                human_in_loop=True,
                on_activity=self.on_activity,
                mcp_tools=self.mcp_tools,
                chat_session=True,
            )
        finally:
            self._running = False
        if self.on_streaming_text:
            self.on_streaming_text(result.get("reply") or "")
        self.last_exit = result["loopExit"]
        if self.on_loop_exit:
            self.on_loop_exit(self.last_exit)
        self.store.append_message(self.session_id, "assistant", result.get("reply") or "")
        state = "cancelled" if self.last_exit == "cancelled" else "completed" if self.last_exit == "done" else "failed"
        self.store.update_state(self.session_id, state)
        if self._followups:
            nxt = self._followups.pop(0)
            return self._send_in_session(nxt)
        return {
            "reply": result.get("reply") or "",
            "loopExit": self.last_exit,
            "sessionId": self.session_id,
            "continueAvailable": self.last_exit == "budget",
            "toolLog": result.get("toolLog") or [],
        }

    def _slash(self, command: str, args: str) -> dict[str, Any] | None:
        def done(reply: str) -> dict[str, Any]:
            return {
                "reply": reply,
                "loopExit": "done",
                "sessionId": self.session_id,
                "continueAvailable": self.continue_available,
                "slash": True,
            }

        if command == "help":
            return done(format_slash_help())
        if command == "clear":
            session = self.store.create(
                task="chat",
                model=(self.llm or {}).get("model"),
                server=(self.llm or {}).get("serverId"),
                mode=self.mode,
                workspace=self.workspace,
            )
            self.session_id = session["id"]
            return done(f"Started chat {session['id']}")
        if command in {"ask", "explore", "plan", "agent"}:
            self.set_mode(command)
            return done(f"Switched to {command} mode.")
        if command == "auto":
            self.set_mode("agent")
            return done("Allow all enabled for this session (Agent mode).")
        if command == "permissions":
            return done("Permissions: default.")
        if command == "goal":
            if not args:
                goal = (self.store.get(self.session_id) or {}).get("goal")
                if goal and goal.get("status") == "open":
                    return done(f"Active goal: {goal['text']}")
                return done("No active goal.")
            if args.lower() == "done":
                self.store.complete_goal(self.session_id)
                return done("Goal marked done.")
            self.store.set_goal(self.session_id, args)
            return done(f"Goal set: {args}")
        if command == "rename-chat":
            if not args:
                return done("Usage: /rename-chat <title>")
            self.rename(args)
            return done(f"Chat renamed to: {args}")
        if command == "shell":
            proc = subprocess.run(args, cwd=self.workspace, shell=True, capture_output=True, text=True)
            return done((proc.stdout or "") + (proc.stderr or ""))
        if command == "loop":
            if args.strip().lower() == "stop":
                if self._loop_timer:
                    self._loop_timer.cancel()
                return done("Loop stopped.")
            return done("Usage: /loop <interval> <prompt>  e.g. /loop 5m run the tests. /loop stop ends it.")
        if command == "instructions":
            path = Path(self.workspace) / "AGENTS.md"
            if path.exists():
                return done(f"{path} already exists.")
            path.write_text("# AGENTS.md\n\nGenerated by the CodeForge SDK.\n", encoding="utf-8")
            return done(f"Wrote {path}")
        if command in {"cards", "plan-run"}:
            task = args or "Implement the cards in docs/ in dependency order."
            self.mode = "agent"
            result = run_orchestrated(
                self.workspace,
                task,
                self.llm or {},
                mode="agent",
                session_id=self.session_id,
                human_in_loop=True,
            )
            return {
                "reply": result.get("reply") or "",
                "loopExit": result.get("loopExit") or "done",
                "sessionId": self.session_id,
                "continueAvailable": False,
            }
        if command in {"review", "review-bugbot", "review-security"}:
            report = run_review(self.workspace, self.llm or {})
            return done(report)
        if command == "worker":
            if not args:
                return done("Usage: /worker <task>")
            return done("NotRun: worker script is missing.")
        if command == "projects":
            if not args:
                return done("Usage: /projects <thread title> | <thread title>")
            return done(f"Proposed threads: {args}. Confirm with /projects confirm <id>.")
        if command == "onboard":
            return done(f"Onboard:\nWorkspace: {self.workspace}\nModel: {(self.llm or {}).get('model')}")
        return None


def open_chat_session(**kwargs: Any) -> ChatSession:
    session = ChatSession(**kwargs)
    session.open()
    return session
