"""Chat attachments."""

from __future__ import annotations

from pathlib import Path


def compose_user_turn(workspace: str, task: str, attachments: list[str] | None) -> tuple[str, str]:
    if not attachments:
        return task, task
    parts = [task]
    for item in attachments:
        path = Path(item)
        abs_path = path if path.is_absolute() else Path(workspace) / item
        if not abs_path.exists():
            raise RuntimeError(f"NotRun: attachment not found: {item}")
        rel = abs_path.name
        if abs_path.is_dir():
            parts.append(f"### Attached folder: {rel}\nNot inlined. Call list on this path before relying on its contents.")
        else:
            parts.append(f"### Attached file: {rel}\nNot inlined. Call read on this path before relying on its contents.")
    llm = "\n\n".join(parts)
    return task, llm
