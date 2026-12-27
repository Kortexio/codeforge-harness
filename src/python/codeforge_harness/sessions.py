"""Chat sessions persisted in state.db."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from .paths import session_wiki_dir
from .state_db import get_state_db


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class SessionStore:
    def create(
        self,
        *,
        task: str,
        model: str | None = None,
        server: str | None = None,
        mode: str = "agent",
        workspace: str | None = None,
        session_id: str | None = None,
    ) -> dict[str, Any]:
        sid = session_id or str(uuid.uuid4())
        now = _now()
        session = {
            "id": sid,
            "title": task[:80] or "chat",
            "task": task,
            "state": "running",
            "model": model,
            "serverName": server,
            "mode": mode,
            "workspaceFolder": workspace,
            "createdAt": now,
            "updatedAt": now,
            "messages": [],
            "goal": None,
        }
        self._write(session)
        session_wiki_dir(sid).mkdir(parents=True, exist_ok=True)
        return session

    def ensure(self, session_id: str, **kwargs: Any) -> dict[str, Any]:
        existing = self.get(session_id)
        if existing:
            return existing
        return self.create(session_id=session_id, **kwargs)

    def get(self, session_id: str) -> dict[str, Any] | None:
        conn = get_state_db()
        row = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if not row:
            return None
        messages = conn.execute(
            "SELECT * FROM messages WHERE session_id = ? ORDER BY idx", (session_id,)
        ).fetchall()
        goal = None
        if row["goal_text"]:
            goal = {"text": row["goal_text"], "status": row["goal_status"] or "open"}
        return {
            "id": row["id"],
            "title": row["title"],
            "task": row["task"],
            "state": row["state"],
            "model": row["model"],
            "serverName": row["server"],
            "mode": row["chat_mode"] or "agent",
            "workspaceFolder": row["workspace"],
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "goal": goal,
            "messages": [
                {
                    "role": m["role"],
                    "content": m["content"],
                    "timestamp": m["ts"],
                    "llmContent": m["llm_content"],
                    "checkpoint": m["checkpoint"],
                }
                for m in messages
            ],
        }

    def list(self) -> list[dict[str, Any]]:
        conn = get_state_db()
        rows = conn.execute("SELECT id FROM sessions ORDER BY updated_at DESC").fetchall()
        return [s for s in (self.get(r["id"]) for r in rows) if s]

    def append_message(self, session_id: str, role: str, content: str, llm_content: str | None = None) -> None:
        session = self.get(session_id)
        if not session:
            raise RuntimeError(f"NotRun: session not found: {session_id}")
        session["messages"].append(
            {
                "role": role,
                "content": content,
                "timestamp": _now(),
                "llmContent": llm_content,
            }
        )
        session["updatedAt"] = _now()
        self._write(session)

    def update_mode(self, session_id: str, mode: str) -> None:
        session = self.get(session_id)
        if not session:
            return
        session["mode"] = mode
        session["updatedAt"] = _now()
        self._write(session)

    def rename(self, session_id: str, title: str) -> None:
        session = self.get(session_id)
        if not session:
            return
        session["title"] = title
        session["updatedAt"] = _now()
        self._write(session)

    def set_goal(self, session_id: str, text: str) -> None:
        session = self.get(session_id)
        if not session:
            return
        session["goal"] = {"text": text, "status": "open"}
        session["updatedAt"] = _now()
        self._write(session)

    def complete_goal(self, session_id: str) -> None:
        session = self.get(session_id)
        if not session or not session.get("goal"):
            return
        session["goal"]["status"] = "done"
        session["updatedAt"] = _now()
        self._write(session)

    def update_state(self, session_id: str, state: str) -> None:
        session = self.get(session_id)
        if not session:
            return
        session["state"] = state
        session["updatedAt"] = _now()
        self._write(session)

    def _write(self, session: dict[str, Any]) -> None:
        conn = get_state_db()
        goal = session.get("goal") or {}
        conn.execute("BEGIN IMMEDIATE")
        try:
            conn.execute(
                """
                INSERT INTO sessions (id, workspace, title, task, state, model, server, created_at, updated_at, goal_text, goal_status, chat_mode)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  workspace=excluded.workspace, title=excluded.title, task=excluded.task, state=excluded.state,
                  model=excluded.model, server=excluded.server, updated_at=excluded.updated_at,
                  goal_text=excluded.goal_text, goal_status=excluded.goal_status, chat_mode=excluded.chat_mode
                """,
                (
                    session["id"],
                    session.get("workspaceFolder"),
                    session["title"],
                    session["task"],
                    session["state"],
                    session.get("model"),
                    session.get("serverName"),
                    session["createdAt"],
                    session["updatedAt"],
                    goal.get("text"),
                    goal.get("status"),
                    session.get("mode"),
                ),
            )
            conn.execute("DELETE FROM messages WHERE session_id = ?", (session["id"],))
            for idx, message in enumerate(session.get("messages") or []):
                conn.execute(
                    """
                    INSERT INTO messages (session_id, idx, role, content, ts, llm_content, checkpoint)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        session["id"],
                        idx,
                        message["role"],
                        message["content"],
                        message.get("timestamp") or _now(),
                        message.get("llmContent"),
                        message.get("checkpoint"),
                    ),
                )
            conn.execute("DELETE FROM sessions_fts WHERE session_id = ?", (session["id"],))
            body = "\n".join(m["content"] for m in session.get("messages") or [])
            conn.execute(
                "INSERT INTO sessions_fts (session_id, title, task, tldr, body) VALUES (?, ?, ?, ?, ?)",
                (session["id"], session["title"], session["task"], "", body),
            )
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
