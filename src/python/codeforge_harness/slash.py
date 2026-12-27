"""Built-in slash commands."""

from __future__ import annotations

import json
from .paths import contract_dir


def list_slash_commands() -> list[dict[str, str]]:
    data = json.loads((contract_dir() / "slash-commands.json").read_text(encoding="utf-8"))
    return list(data.get("commands") or [])


def parse_slash_input(text: str) -> tuple[str, str] | None:
    trimmed = text.strip()
    if not trimmed.startswith("/"):
        return None
    parts = trimmed[1:].split(None, 1)
    if not parts:
        return None
    return parts[0].lower(), (parts[1] if len(parts) > 1 else "")


def format_slash_help() -> str:
    return "\n".join(f"/{c['name']} — {c['description']}" for c in list_slash_commands())
