"""Settings facade: settings.json without secrets, prefs.json, disk vault."""

from __future__ import annotations

import json
import os
from typing import Any

from .paths import ensure_home_layout, prefs_file, settings_file
from .secrets import read_secrets, server_api_key, set_server_api_key, write_secrets


def _strip_secrets(state: dict[str, Any]) -> dict[str, Any]:
    servers = []
    for server in state.get("servers") or []:
        row = dict(server)
        row.pop("apiKey", None)
        servers.append(row)
    mcp = []
    for item in state.get("mcpServers") or []:
        row = dict(item)
        row.pop("apiKey", None)
        row.pop("env", None)
        row.pop("headers", None)
        mcp.append(row)
    return {
        **state,
        "servers": servers,
        "mcpServers": mcp,
    }


class Settings:
    def __init__(self) -> None:
        self._state: dict[str, Any] | None = None

    def open(self) -> dict[str, Any]:
        ensure_home_layout()
        path = settings_file()
        if path.is_file():
            self._state = json.loads(path.read_text(encoding="utf-8"))
        else:
            self._state = {
                "servers": [],
                "activeServerId": None,
                "activeModel": None,
                "mcpServers": [],
            }
        return self.get_state()

    def get_state(self) -> dict[str, Any]:
        if self._state is None:
            self.open()
        assert self._state is not None
        state = json.loads(json.dumps(self._state))
        secrets = read_secrets()
        for server in state.get("servers") or []:
            key = (secrets.get("servers") or {}).get(server.get("id"), {}).get("apiKey")
            if key:
                server["apiKey"] = key
        for mcp in state.get("mcpServers") or []:
            entry = (secrets.get("mcp") or {}).get(mcp.get("id")) or {}
            if entry.get("apiKey"):
                mcp["apiKey"] = entry["apiKey"]
            if entry.get("env"):
                mcp["env"] = entry["env"]
            if entry.get("headers"):
                mcp["headers"] = entry["headers"]
        return state

    def save(self, state: dict[str, Any]) -> None:
        ensure_home_layout()
        secrets = read_secrets()
        servers_vault = dict(secrets.get("servers") or {})
        for server in state.get("servers") or []:
            key = str(server.get("apiKey") or "").strip()
            if key:
                servers_vault[server["id"]] = {"apiKey": key}
        mcp_vault = dict(secrets.get("mcp") or {})
        for mcp in state.get("mcpServers") or []:
            if mcp.get("apiKey") or mcp.get("env") or mcp.get("headers"):
                mcp_vault[mcp["id"]] = {
                    "apiKey": mcp.get("apiKey"),
                    "env": mcp.get("env"),
                    "headers": mcp.get("headers"),
                }
        secrets["servers"] = servers_vault
        secrets["mcp"] = mcp_vault
        write_secrets(secrets)
        persisted = _strip_secrets(state)
        path = settings_file()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(persisted, indent=2), encoding="utf-8")
        self._state = persisted

    def set_active_model(self, server_id: str, model: str) -> None:
        state = self.get_state()
        state["activeServerId"] = server_id
        state["activeModel"] = model
        self.save(state)

    def get_prefs(self) -> dict[str, Any]:
        path = prefs_file()
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else {}
        except (OSError, json.JSONDecodeError):
            return {}

    def set_prefs(self, patch: dict[str, Any]) -> None:
        prefs = self.get_prefs()
        prefs.update(patch)
        path = prefs_file()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(prefs, indent=2), encoding="utf-8")

    def get_secrets(self) -> dict[str, Any]:
        return read_secrets()

    def set_server_api_key(self, server_id: str, api_key: str) -> None:
        set_server_api_key(server_id, api_key)

    def active_llm(self) -> dict[str, Any]:
        state = self.get_state()
        servers = [s for s in state.get("servers") or [] if s.get("enabled") is not False]
        server = next((s for s in servers if s.get("id") == state.get("activeServerId")), None)
        if not server or not str(server.get("baseUrl") or "").strip():
            raise RuntimeError("NotRun: no usable active server")
        models = server.get("models") or []
        model = state.get("activeModel") or (models[0] if models else "")
        if not model:
            raise RuntimeError(f"NotRun: no model selected on server {server.get('name')}")
        api_key = (
            str(server.get("apiKey") or "").strip()
            or server_api_key(str(server.get("id")))
            or os.environ.get("CODEFORGE_API_KEY", "").strip()
        )
        return {"server": server, "model": model, "apiKey": api_key}

    def mcp_servers(self) -> list[dict[str, Any]]:
        state = self.get_state()
        return [s for s in state.get("mcpServers") or [] if s.get("enabled") is not False]
