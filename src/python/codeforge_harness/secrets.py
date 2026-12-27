"""Disk secret vault at {home}/ai/secrets.json. Never written into settings.json."""

from __future__ import annotations

import json
from typing import Any

from .paths import secrets_file


def read_secrets() -> dict[str, Any]:
    path = secrets_file()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def write_secrets(data: dict[str, Any]) -> None:
    path = secrets_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(f".{id(data)}.tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    tmp.replace(path)


def server_api_key(server_id: str) -> str:
    data = read_secrets()
    servers = data.get("servers") or {}
    entry = servers.get(server_id) or {}
    return str(entry.get("apiKey") or "").strip()


def set_server_api_key(server_id: str, api_key: str) -> None:
    data = read_secrets()
    servers = dict(data.get("servers") or {})
    servers[server_id] = {"apiKey": api_key.strip()}
    data["servers"] = servers
    write_secrets(data)
