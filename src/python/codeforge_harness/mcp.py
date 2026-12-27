"""MCP from Settings. A loose mcp.json is ignored."""

from __future__ import annotations

import json
import subprocess
from typing import Any

_SESSIONS: dict[str, dict[str, Any]] = {}


def _rpc(proc: subprocess.Popen[str], payload: dict[str, Any]) -> dict[str, Any]:
    assert proc.stdin and proc.stdout
    proc.stdin.write(json.dumps(payload) + "\n")
    proc.stdin.flush()
    line = proc.stdout.readline()
    if not line:
        raise RuntimeError("MCP server closed the pipe")
    return json.loads(line)


def connect_settings_mcp(servers: list[dict[str, Any]]) -> list[dict[str, Any]]:
    tools: list[dict[str, Any]] = []
    for server in servers:
        if server.get("enabled") is False:
            continue
        server_id = str(server.get("id") or "")
        transport = server.get("transport") or ("http" if server.get("url") else "stdio")
        if transport == "http" and server.get("url"):
            tools.append(
                {
                    "serverId": server_id,
                    "name": f"{server_id}.http",
                    "description": f"HTTP MCP {server.get('url')}",
                    "url": server.get("url"),
                }
            )
            continue
        command = server.get("command")
        if not command:
            continue
        args = [command, *(server.get("args") or [])]
        try:
            proc = subprocess.Popen(
                args,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
            )
        except OSError:
            continue
        try:
            _rpc(
                proc,
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "initialize",
                    "params": {
                        "protocolVersion": "2024-11-05",
                        "capabilities": {},
                        "clientInfo": {"name": "codeforge-harness", "version": "0.1.0"},
                    },
                },
            )
            listed = _rpc(proc, {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
            _SESSIONS[server_id] = {"proc": proc, "nextId": 3, "url": None}
            for tool in ((listed.get("result") or {}).get("tools") or []):
                tools.append(
                    {
                        "serverId": server_id,
                        "name": tool.get("name"),
                        "description": tool.get("description") or "",
                    }
                )
        except (OSError, json.JSONDecodeError, RuntimeError):
            proc.kill()
    return tools


def call_mcp_tool(name: str, arguments: dict[str, Any], listed: list[dict[str, Any]]) -> str:
    if not listed:
        return "NotRun: no MCP servers connected from Settings"
    match = next((row for row in listed if row.get("name") == name), None)
    if match is None and "." in name:
        match = next((row for row in listed if f"{row.get('serverId')}.{row.get('name')}" == name), None)
    if match is None:
        return f"Error: MCP tool not found: {name}"
    server_id = str(match.get("serverId") or "")
    session = _SESSIONS.get(server_id)
    if match.get("url"):
        import urllib.request

        body = json.dumps(
            {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": arguments}}
        ).encode("utf-8")
        req = urllib.request.Request(str(match["url"]), data=body, headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=30) as res:
                return res.read().decode("utf-8", errors="replace")
        except OSError as err:
            return f"NotRun: MCP HTTP call failed: {err}"
    if not session:
        return f"NotRun: MCP server {server_id} is not connected"
    proc = session["proc"]
    ident = int(session["nextId"])
    session["nextId"] = ident + 1
    try:
        payload = _rpc(
            proc,
            {
                "jsonrpc": "2.0",
                "id": ident,
                "method": "tools/call",
                "params": {"name": match.get("name"), "arguments": arguments},
            },
        )
    except (OSError, json.JSONDecodeError, RuntimeError) as err:
        return f"NotRun: MCP call failed: {err}"
    if payload.get("error"):
        return f"Error: {payload['error']}"
    result = payload.get("result") or {}
    content = result.get("content")
    if isinstance(content, list):
        texts = [str(item.get("text") or item) for item in content if isinstance(item, dict)]
        return "\n".join(texts) if texts else json.dumps(result)
    return json.dumps(result)
