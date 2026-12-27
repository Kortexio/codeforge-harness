from __future__ import annotations

import json
import os
import urllib.request
from pathlib import Path

import pytest

from codeforge_harness.chat import open_chat_session
from codeforge_harness.loop import run_agent
from codeforge_harness.settings import Settings

LIVE = os.environ.get("CODEFORGE_LIVE") == "1"
BASE = os.environ.get("CODEFORGE_TEST_BASE_URL", "https://server.kortexio.io/v1").rstrip("/")
MODEL = os.environ.get("CODEFORGE_TEST_MODEL", "qwen4-35b-a3b-gsq-rco-iq3_xxs")


def _key() -> str:
    env = os.environ.get("CODEFORGE_API_KEY", "").strip()
    if env:
        return env
    try:
        return Settings().active_llm()["apiKey"]
    except Exception:
        return ""


def _probe() -> str | None:
    key = _key()
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    req = urllib.request.Request(f"{BASE}/models", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            if resp.status != 200:
                return f"NotRun: live server HTTP {resp.status}"
    except Exception as err:  # noqa: BLE001
        text = str(err)
        if "401" in text or "403" in text:
            return "NotRun: missing CODEFORGE_API_KEY and SDK vault key"
        return f"NotRun: live server unreachable ({err})"
    return None


@pytest.mark.skipif(not LIVE, reason="CODEFORGE_LIVE is not 1")
def test_live_chat_writes_marker(tmp_path: Path, monkeypatch) -> None:
    reason = _probe()
    if reason:
        pytest.fail(reason)
    home = tmp_path / "home"
    workspace = tmp_path / "ws"
    home.mkdir()
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    marker = "LIVE_MARKER_PY"
    session = open_chat_session(
        workspace=str(workspace),
        codeforge_home=str(home),
        llm={"baseUrl": BASE, "model": MODEL, "apiKey": _key(), "provider": "openai"},
        connect_mcp=False,
        max_steps=12,
        hard_cap=24,
    )
    session.send(f"Create a file named marker.txt whose entire contents are exactly {marker}")
    written = workspace / "marker.txt"
    assert written.is_file()
    assert marker in written.read_text(encoding="utf-8")
    second = session.send("What marker did you write? Reply with the marker text.")
    assert marker in second["reply"]
    session.close()
