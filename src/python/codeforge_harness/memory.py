"""Lessons, status, and session wiki on the shared disk layout."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .paths import project_memory_dir, session_wiki_dir


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def lessons_path(workspace: str) -> Path:
    return project_memory_dir(workspace) / "lessons.json"


def load_lessons(workspace: str) -> dict[str, Any]:
    path = lessons_path(workspace)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("lessons"), list):
            return data
    except (OSError, json.JSONDecodeError):
        pass
    return {"version": 1, "workspace": workspace, "lessons": []}


def record_lesson(workspace: str, *, lesson_id: str, title: str, pattern: str, advice: str, evidence: str) -> None:
    data = load_lessons(workspace)
    found = next((row for row in data["lessons"] if row.get("id") == lesson_id), None)
    if found:
        found["hits"] = int(found.get("hits") or 0) + 1
        found["lastSeen"] = _now()
        evidence_list = list(found.get("evidence") or [])
        evidence_list.append(evidence)
        found["evidence"] = evidence_list[-8:]
    else:
        data["lessons"].append(
            {
                "id": lesson_id,
                "kind": "shell",
                "title": title,
                "pattern": pattern,
                "advice": advice,
                "hits": 1,
                "lastSeen": _now(),
                "evidence": [evidence],
            }
        )
    path = lessons_path(workspace)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")


def lessons_prompt(workspace: str) -> str:
    data = load_lessons(workspace)
    rows = [row for row in data.get("lessons") or [] if not row.get("inactive")]
    if not rows:
        return ""
    lines = ["## LESSONS"]
    for row in rows[:12]:
        lines.append(f"- {row.get('title')}: {row.get('advice')}")
    return "\n".join(lines)


def status_path(workspace: str) -> Path:
    return project_memory_dir(workspace) / "status.json"


def write_status(workspace: str, entry: dict[str, Any]) -> None:
    path = status_path(workspace)
    path.parent.mkdir(parents=True, exist_ok=True)
    current = {
        "updatedAt": _now(),
        "source": entry.get("source") or "model",
        "objective": str(entry.get("objective") or ""),
        "stoppedAt": str(entry.get("stoppedAt") or entry.get("stopped_at") or ""),
        "next": str(entry.get("next") or ""),
        "blockers": str(entry.get("blockers") or ""),
        "files": list(entry.get("files") or []),
        "outcome": entry.get("outcome") or "done",
        "sessionId": entry.get("sessionId"),
    }
    history: list[dict[str, Any]] = []
    if path.is_file():
        try:
            prev = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(prev.get("current"), dict):
                history = [prev["current"], *(prev.get("history") or [])][:20]
        except (OSError, json.JSONDecodeError):
            history = []
    body = {"version": 2, "current": current, "history": history, "digest": current["stoppedAt"][:2000]}
    path.write_text(json.dumps(body, indent=2), encoding="utf-8")
    md = project_memory_dir(workspace) / "status.md"
    md.write_text(
        f"# Status\n\n{current['objective']}\n\nStopped at: {current['stoppedAt']}\nNext: {current['next']}\n",
        encoding="utf-8",
    )


def status_prompt(workspace: str) -> str:
    path = status_path(workspace)
    if not path.is_file():
        return "## PROJECT STATUS\nNo status file yet (.CodeForge/memory/status.json)."
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        current = data.get("current") or data
        return (
            "## PROJECT STATUS\n"
            f"Objective: {current.get('objective', '')}\n"
            f"Stopped at: {current.get('stoppedAt', '')}\n"
            f"Next: {current.get('next', '')}"
        )
    except (OSError, json.JSONDecodeError):
        return "## PROJECT STATUS\nstatus.json could not be read."


def wiki_write(session_id: str, page_id: str, title: str, content: str) -> None:
    folder = session_wiki_dir(session_id)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{page_id}.md").write_text(f"# {title}\n\n{content}\n", encoding="utf-8")
    index = folder / "index.md"
    pages = sorted(p.name for p in folder.glob("*.md") if p.name != "index.md")
    index.write_text("# Session wiki\n\n" + "\n".join(f"- {name}" for name in pages) + "\n", encoding="utf-8")


def wiki_read(session_id: str, page_id: str) -> str:
    path = session_wiki_dir(session_id) / f"{page_id}.md"
    if not path.is_file():
        return f"NotRun: wiki page not found: {page_id}"
    return path.read_text(encoding="utf-8")


def project_wiki_dir(workspace: str) -> Path:
    return Path(workspace) / ".CodeForge" / "wiki"


def project_wiki_write(workspace: str, page_id: str, title: str, content: str) -> None:
    folder = project_wiki_dir(workspace)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{page_id}.md").write_text(f"# {title}\n\n{content}\n", encoding="utf-8")


def project_wiki_read(workspace: str, page_id: str) -> str | None:
    path = project_wiki_dir(workspace) / f"{page_id}.md"
    if not path.is_file():
        return None
    return path.read_text(encoding="utf-8")


def project_wiki_list(workspace: str) -> list[str]:
    folder = project_wiki_dir(workspace)
    if not folder.is_dir():
        return []
    return sorted(p.stem for p in folder.glob("*.md") if p.name != "facts.md")


def project_wiki_search(workspace: str, query: str, limit: int = 8) -> list[tuple[str, str]]:
    needle = query.strip().lower()
    hits: list[tuple[str, str]] = []
    folder = project_wiki_dir(workspace)
    if not folder.is_dir() or not needle:
        return hits
    for path in sorted(folder.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        if needle in text.lower() or needle in path.stem.lower():
            hits.append((path.stem, text[:300]))
        if len(hits) >= limit:
            break
    return hits


def project_wiki_add_fact(workspace: str, key: str, value: str, reason: str | None = None) -> str:
    folder = project_wiki_dir(workspace)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / "facts.json"
    facts: list[dict[str, str]] = []
    if path.is_file():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, list):
                facts = [row for row in data if isinstance(row, dict)]
        except (OSError, json.JSONDecodeError):
            facts = []
    facts = [row for row in facts if row.get("key") != key]
    fact_id = f"fact-{len(facts) + 1}"
    facts.append({"id": fact_id, "key": key, "value": value, "reason": reason or ""})
    path.write_text(json.dumps(facts, indent=2), encoding="utf-8")
    return fact_id


def project_wiki_facts(workspace: str) -> list[dict[str, str]]:
    path = project_wiki_dir(workspace) / "facts.json"
    if not path.is_file():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    return [row for row in data if isinstance(row, dict)] if isinstance(data, list) else []
