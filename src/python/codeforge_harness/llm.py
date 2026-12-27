"""OpenAI-compatible and native Anthropic HTTP clients."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any


def llm_timeout_sec() -> float:
    raw = os.environ.get("CODEFORGE_LLM_TIMEOUT_SEC", "").strip()
    if raw:
        try:
            value = float(raw)
            if value > 0:
                return value
        except ValueError:
            pass
    return 600.0


def _post(url: str, headers: dict[str, str], body: dict[str, Any], timeout: float | None = None) -> dict[str, Any]:
    wait = llm_timeout_sec() if timeout is None else timeout
    data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=wait) as resp:
            raw = resp.read().decode("utf-8")
    except TimeoutError as err:
        raise RuntimeError(f"NotRun: LLM timeout after {wait:.0f}s") from err
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"LLM HTTP {err.code}: {detail[:500]}") from err
    except urllib.error.URLError as err:
        raise RuntimeError(f"NotRun: LLM unreachable ({err})") from err
    return json.loads(raw)


def chat_complete(
    *,
    base_url: str,
    model: str,
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]] | None = None,
    api_key: str = "",
    provider: str = "openai",
    cancelled: Any = None,
) -> dict[str, Any]:
    if cancelled and cancelled():
        raise RuntimeError("cancelled")
    kind = (provider or "openai").lower()
    if kind == "anthropic" and "anthropic.com" in (base_url or "https://api.anthropic.com"):
        return _anthropic(model, messages, tools, api_key)
    url = base_url.rstrip("/") + "/chat/completions"
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    payload: dict[str, Any] = {"model": model, "messages": messages, "stream": False}
    if tools:
        payload["tools"] = tools
    data = _post(url, headers, payload)
    choice = (data.get("choices") or [{}])[0]
    message = choice.get("message") or {}
    return {
        "content": message.get("content") or "",
        "tool_calls": message.get("tool_calls") or [],
        "finish_reason": choice.get("finish_reason") or "stop",
        "usage": data.get("usage") or {},
    }


def _anthropic(model: str, messages: list[dict[str, Any]], tools: list[dict[str, Any]] | None, api_key: str) -> dict[str, Any]:
    system = ""
    converted: list[dict[str, Any]] = []
    for msg in messages:
        if msg.get("role") == "system":
            system += str(msg.get("content") or "")
            continue
        converted.append({"role": msg.get("role"), "content": msg.get("content") or ""})
    body: dict[str, Any] = {"model": model, "max_tokens": 4096, "messages": converted}
    if system:
        body["system"] = system
    if tools:
        body["tools"] = [
            {
                "name": t["function"]["name"],
                "description": t["function"].get("description") or "",
                "input_schema": t["function"].get("parameters") or {"type": "object", "properties": {}},
            }
            for t in tools
            if t.get("function")
        ]
    headers = {
        "Content-Type": "application/json",
        "x-api-key": api_key,
        "anthropic-version": "2023-06-01",
    }
    data = _post("https://api.anthropic.com/v1/messages", headers, body)
    content = ""
    tool_calls: list[dict[str, Any]] = []
    for block in data.get("content") or []:
        if block.get("type") == "text":
            content += block.get("text") or ""
        elif block.get("type") == "tool_use":
            tool_calls.append(
                {
                    "id": block.get("id"),
                    "type": "function",
                    "function": {"name": block.get("name"), "arguments": json.dumps(block.get("input") or {})},
                }
            )
    return {"content": content, "tool_calls": tool_calls, "finish_reason": data.get("stop_reason") or "stop", "usage": data.get("usage") or {}}


def parse_tool_calls(message: dict[str, Any]) -> list[dict[str, Any]]:
    calls = []
    for raw in message.get("tool_calls") or []:
        fn = raw.get("function") or {}
        args = fn.get("arguments") or {}
        if isinstance(args, str):
            try:
                args = json.loads(args) if args.strip() else {}
            except json.JSONDecodeError:
                args = {"_raw": args}
        calls.append({"id": raw.get("id") or "", "name": fn.get("name") or raw.get("name"), "arguments": args})
    if calls:
        return calls
    content = str(message.get("content") or "")
    # Prose JSON tool call
    stripped = content.strip()
    if stripped.startswith("{") and '"name"' in stripped:
        try:
            obj = json.loads(stripped)
            if obj.get("name"):
                return [{"id": "prose", "name": obj["name"], "arguments": obj.get("arguments") or obj.get("parameters") or {}}]
        except json.JSONDecodeError:
            pass
    # XML-style <tool_call> blocks used by some local models
    if "<tool_call>" in content:
        import re

        for block in re.findall(r"<tool_call>(.*?)</tool_call>", content, flags=re.S):
            try:
                obj = json.loads(block)
                calls.append({"id": "xml", "name": obj.get("name"), "arguments": obj.get("arguments") or {}})
            except json.JSONDecodeError:
                continue
    return calls
