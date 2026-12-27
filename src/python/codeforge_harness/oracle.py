"""Workspace verification oracle (.CodeForge/oracle.json)."""

from __future__ import annotations

import json
import subprocess
import time
from pathlib import Path
from typing import Any

from .paths import oracle_file


def detect_oracle(workspace: str) -> dict[str, Any] | None:
    path = oracle_file(workspace)
    if not path.is_file():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    commands: list[str] = []
    if isinstance(raw.get("commands"), list):
        commands = [str(c).strip() for c in raw["commands"] if str(c).strip()]
    elif isinstance(raw.get("command"), str) and raw["command"].strip():
        commands = [raw["command"].strip()]
    if commands:
        return {"commands": commands}
    none = raw.get("none")
    if isinstance(none, str) and none.strip():
        return {"commands": [], "none": none.strip()}
    return None


def write_oracle(workspace: str, commands: list[str] | None = None, none: str | None = None) -> None:
    path = oracle_file(workspace)
    path.parent.mkdir(parents=True, exist_ok=True)
    if commands:
        body: dict[str, Any] = {"commands": commands}
    else:
        reason = (none or "").strip()
        if not reason:
            raise RuntimeError("NotRun: oracle none requires a reason")
        body = {"none": reason}
    path.write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")


def run_oracle(workspace: str) -> dict[str, Any]:
    cfg = detect_oracle(workspace)
    if not cfg:
        return {"ok": False, "commands": [], "output": "NotRun: oracle.json is missing", "none": None}
    if cfg.get("none"):
        return {"ok": True, "commands": [], "output": cfg["none"], "none": cfg["none"]}
    started = time.time()
    output_parts: list[str] = []
    ran: list[str] = []
    for command in cfg["commands"]:
        ran.append(command)
        proc = subprocess.run(
            command,
            cwd=workspace,
            shell=True,
            capture_output=True,
            text=True,
            timeout=120,
        )
        chunk = (proc.stdout or "") + (proc.stderr or "")
        output_parts.append(chunk)
        if proc.returncode != 0:
            return {
                "ok": False,
                "commands": ran,
                "output": "\n".join(output_parts),
                "durationMs": int((time.time() - started) * 1000),
            }
    return {
        "ok": True,
        "commands": ran,
        "output": "\n".join(output_parts),
        "durationMs": int((time.time() - started) * 1000),
    }
