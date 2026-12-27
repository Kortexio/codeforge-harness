"""Multi-step checklist for the agent."""

from __future__ import annotations

from typing import Any

_BY_SESSION: dict[str, list[dict[str, str]]] = {}


def _key(session_id: str | None) -> str:
    return (session_id or "").strip() or "default"


def get_todos(session_id: str | None) -> list[dict[str, str]]:
    return list(_BY_SESSION.get(_key(session_id), []))


def format_todos(session_id: str | None) -> str:
    todos = get_todos(session_id)
    if not todos:
        return "(no todos)"
    return "\n".join(f"- [{t['status']}] {t['id']}: {t['content']}" for t in todos)


def write_todos(session_id: str | None, todos: list[dict[str, Any]], *, merge: bool = True) -> list[dict[str, str]]:
    sid = _key(session_id)
    prev = list(_BY_SESSION.get(sid, [])) if merge else []
    by_id = {row["id"]: row for row in prev}
    i = 0
    for raw in todos:
        content = str(raw.get("content") or "").strip()
        if not content:
            continue
        ident = str(raw.get("id") or "").strip()
        if not ident:
            i += 1
            ident = f"t{i}"
        status = str(raw.get("status") or by_id.get(ident, {}).get("status") or "pending")
        by_id[ident] = {"id": ident, "content": content, "status": status}
    next_rows = list(by_id.values())
    _BY_SESSION[sid] = next_rows
    return next_rows
