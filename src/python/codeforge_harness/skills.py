"""Load skills from disk. Catalog goes on the skill tool; the body loads on call."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from .paths import catalog_home, home_root, skills_dir

_CACHE: list[dict[str, Any]] | None = None
_CACHE_KEY = ""


def _parse_frontmatter(raw: str) -> tuple[dict[str, str], str]:
    text = raw.lstrip("\ufeff")
    match = re.match(r"^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$", text)
    if not match:
        return {}, text.strip()
    meta: dict[str, str] = {}
    for line in match.group(1).splitlines():
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        meta[key.strip()] = value.strip().strip("'\"")
    return meta, match.group(2).strip()


def _load_file(path: Path, fallback: str, scope: str) -> dict[str, Any] | None:
    try:
        raw = path.read_text(encoding="utf-8")
    except OSError:
        return None
    meta, body = _parse_frontmatter(raw)
    title = meta.get("name") or meta.get("title") or fallback
    enabled = meta.get("enabled", "true").lower() not in {"false", "0"}
    return {
        "id": f"{scope}:{title}",
        "title": title,
        "description": meta.get("description") or "",
        "body": body,
        "enabled": enabled,
        "path": str(path),
        "scope": scope,
    }


def _load_dir(folder: Path, scope: str, out: list[dict[str, Any]]) -> None:
    if not folder.is_dir():
        return
    for path in sorted(folder.iterdir()):
        if path.is_dir():
            for nested in ("SKILL.md", "skill.md"):
                nested_path = path / nested
                if nested_path.is_file():
                    row = _load_file(nested_path, path.name, scope)
                    if row:
                        out.append(row)
                    break
            continue
        if path.suffix.lower() not in {".md", ".mdc"}:
            continue
        row = _load_file(path, path.stem, scope)
        if row:
            out.append(row)


def reload_skills(workspace: str | None = None) -> list[dict[str, Any]]:
    global _CACHE, _CACHE_KEY
    rows: list[dict[str, Any]] = []
    _load_dir(skills_dir(), "global", rows)
    homes = {home_root(), catalog_home()}
    for home in homes:
        _load_dir(home / "skills", "global", rows)
    if workspace:
        _load_dir(Path(workspace) / ".CodeForge" / "skills", "workspace", rows)
        _load_dir(Path(workspace) / ".opencode" / "skills", "workspace", rows)
    _CACHE = rows
    _CACHE_KEY = f"{home_root()}|{workspace or ''}"
    return rows


def list_skills(workspace: str | None = None) -> list[dict[str, Any]]:
    if _CACHE is None or _CACHE_KEY != f"{home_root()}|{workspace or ''}":
        reload_skills(workspace)
    return [row for row in (_CACHE or []) if row.get("enabled") is not False]


def format_skill_catalog(workspace: str | None = None, max_chars: int = 8000) -> str:
    rows = list_skills(workspace)
    if not rows:
        return "(no skills registered)"
    lines = []
    seen: set[str] = set()
    for row in rows:
        key = str(row["title"]).strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        desc = f" — {row['description']}" if row.get("description") else ""
        lines.append(f"- {row['id']}: {row['title']}{desc}")
    text = "\n".join(lines)
    if len(text) > max_chars:
        return text[: max_chars - 1] + "…"
    return text


def resolve_skill(name: str, workspace: str | None = None) -> dict[str, str] | None:
    query = name.strip().lower()
    if not query:
        return None
    for row in list_skills(workspace):
        title = str(row["title"]).strip().lower()
        sid = str(row["id"]).strip().lower()
        if query in {title, sid} or sid.endswith(":" + query):
            return {"title": str(row["title"]), "body": str(row["body"]).strip()}
    return None


def skill_tool_description(workspace: str | None = None) -> str:
    return "\n".join(
        [
            "Load a playbook/skill by id or title when you need domain conventions or a workflow.",
            "Available skills:",
            format_skill_catalog(workspace),
        ]
    )


def apply_skill_catalog(tools: list[dict[str, Any]], workspace: str | None = None) -> list[dict[str, Any]]:
    reload_skills(workspace)
    out = []
    for tool in tools:
        fn = dict(tool.get("function") or {})
        if fn.get("name") == "skill":
            fn["description"] = skill_tool_description(workspace)
            out.append({**tool, "function": fn})
        else:
            out.append(tool)
    return out


def run_skill_tool(args: dict[str, Any], workspace: str | None = None) -> str:
    name = str(args.get("name") or args.get("id") or "").strip()
    catalog = format_skill_catalog(workspace)
    if not name:
        return f"Error: skill name required. Catalog:\n{catalog}"
    resolved = resolve_skill(name, workspace)
    if not resolved:
        return f'Error: unknown skill "{name}". Catalog:\n{catalog}'
    body = resolved["body"]
    if len(body) > 6000:
        body = body[:5999] + "…"
    return f"# Skill: {resolved['title']}\n\n{body}"
