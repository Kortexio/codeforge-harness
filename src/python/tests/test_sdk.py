from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

from codeforge_harness.chat import open_chat_session
from codeforge_harness.loop import run_agent
from codeforge_harness.memory import load_lessons
from codeforge_harness.oracle import write_oracle
from codeforge_harness.settings import Settings
from codeforge_harness.state_db import close_state_db, search_sessions
from scripted_server import ScriptedModel


def _home(tmp_path: Path) -> Path:
    home = tmp_path / "home"
    (home / "ai").mkdir(parents=True)
    (home / "ai" / "settings.json").write_text(
        json.dumps(
            {
                "servers": [
                    {
                        "id": "scripted",
                        "name": "Scripted",
                        "kind": "openai",
                        "baseUrl": "http://127.0.0.1:9/v1",
                        "models": ["scripted-model"],
                        "enabled": True,
                    }
                ],
                "activeServerId": "scripted",
                "activeModel": "scripted-model",
                "mcpServers": [],
            }
        ),
        encoding="utf-8",
    )
    return home


def test_settings_round_trip_and_vault(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    settings = Settings()
    settings.open()
    settings.save(
        {
            "servers": [
                {
                    "id": "scripted",
                    "name": "Scripted",
                    "kind": "openai",
                    "baseUrl": "http://127.0.0.1:9/v1",
                    "models": ["scripted-model"],
                    "enabled": True,
                    "apiKey": "vault-secret-key",
                }
            ],
            "activeServerId": "scripted",
            "activeModel": "scripted-model",
            "mcpServers": [],
        }
    )
    disk = json.loads((home / "ai" / "settings.json").read_text(encoding="utf-8"))
    assert "apiKey" not in disk["servers"][0]
    assert "vault-secret-key" not in (home / "ai" / "settings.json").read_text(encoding="utf-8")
    secrets = json.loads((home / "ai" / "secrets.json").read_text(encoding="utf-8"))
    assert secrets["servers"]["scripted"]["apiKey"] == "vault-secret-key"
    assert Settings().active_llm()["apiKey"] == "vault-secret-key"


def test_write_and_history(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    (workspace / "hello.txt").write_text("Hello, World!\n", encoding="utf-8")
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    rounds = {"n": 0}

    def handler(body):
        rounds["n"] += 1
        if rounds["n"] == 1:
            return {"tool_calls": [{"name": "write", "arguments": {"path": "out.txt", "content": "from python\n"}}]}
        if rounds["n"] == 2:
            return {
                "tool_calls": [
                    {"name": "set_verify_command", "arguments": {"none": "plain directory"}},
                    {"name": "submit_and_exit", "arguments": {"summary": "wrote out.txt", "verified": True}},
                ]
            }
        blob = json.dumps(body.get("messages") or [])
        assert "Write out.txt" in blob
        return {"content": "history ok"}

    model = ScriptedModel(handler)
    model.start()
    try:
        session = open_chat_session(
            workspace=str(workspace),
            codeforge_home=str(home),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test", "provider": "openai"},
            connect_mcp=False,
        )
        first = session.send("Write out.txt with from python")
        assert (workspace / "out.txt").read_text(encoding="utf-8") == "from python\n"
        second = session.send("What did we write?")
        assert first["sessionId"] == second["sessionId"]
        hits = search_sessions(session.session_id[:8] and "Write", str(workspace))
        assert any(hit["sessionId"] == session.session_id for hit in search_sessions("Write", str(workspace)))
        session.close()
    finally:
        model.stop()
        close_state_db()


def test_slash_goal_and_modes(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    session = open_chat_session(
        workspace=str(workspace),
        codeforge_home=str(home),
        llm={"baseUrl": "http://127.0.0.1:9/v1", "model": "scripted-model", "apiKey": "test"},
        connect_mcp=False,
    )
    result = session.send("/goal ship python")
    assert "ship python" in result["reply"]
    session.send("/ask")
    assert session.mode == "ask"
    session.close()


def test_ask_user_without_callback(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    rounds = {"n": 0}

    def handler(body):
        rounds["n"] += 1
        if rounds["n"] == 1:
            return {"tool_calls": [{"name": "ask_user", "arguments": {"question": "Ship it?"}}]}
        blob = json.dumps(body.get("messages") or [])
        assert "NotRun: ask_user needs an onAskUser host callback" in blob
        return {"content": "asked"}

    model = ScriptedModel(handler)
    model.start()
    try:
        session = open_chat_session(
            workspace=str(workspace),
            codeforge_home=str(home),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            connect_mcp=False,
        )
        session.send("Ask the user")
        session.close()
    finally:
        model.stop()
        close_state_db()


def test_edit_missing_old_string(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    (workspace / "hello.txt").write_text("Hello, World!\n", encoding="utf-8")
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    rounds = {"n": 0}

    def handler(body):
        rounds["n"] += 1
        if rounds["n"] == 1:
            return {"tool_calls": [{"name": "read", "arguments": {"path": "hello.txt"}}]}
        if rounds["n"] == 2:
            return {
                "tool_calls": [
                    {
                        "name": "edit",
                        "arguments": {"path": "hello.txt", "old_string": "missing", "new_string": "x"},
                    }
                ]
            }
        blob = json.dumps(body.get("messages") or [])
        assert "old_string was not found" in blob
        return {"content": "refused"}

    model = ScriptedModel(handler)
    model.start()
    try:
        session = open_chat_session(
            workspace=str(workspace),
            codeforge_home=str(home),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            connect_mcp=False,
        )
        session.send("Edit hello.txt")
        assert (workspace / "hello.txt").read_text(encoding="utf-8") == "Hello, World!\n"
        session.close()
    finally:
        model.stop()
        close_state_db()


def test_oracle_red_is_not_done(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    write_oracle(str(workspace), commands=["exit 1"])
    rounds = {"n": 0}

    def handler(body):
        rounds["n"] += 1
        if rounds["n"] == 1:
            return {"tool_calls": [{"name": "write", "arguments": {"path": "a.txt", "content": "x\n"}}]}
        return {"content": "done"}

    model = ScriptedModel(handler)
    model.start()
    try:
        result = run_agent(
            workspace=str(workspace),
            task="write a.txt",
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            max_steps=4,
            hard_cap=4,
        )
        assert result["loopExit"] != "done" or "Oracle red" in json.dumps(model.requests)
        assert result["loopExit"] != "done"
    finally:
        model.stop()
        close_state_db()


def test_invalid_shell_writes_lesson(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    rounds = {"n": 0}

    def handler(body):
        rounds["n"] += 1
        if rounds["n"] == 1:
            return {"tool_calls": [{"name": "shell", "arguments": {"command": "cf_missing_command_xyz"}}]}
        return {"content": "shell failed"}

    model = ScriptedModel(handler)
    model.start()
    try:
        run_agent(
            workspace=str(workspace),
            task="run a bad command",
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            session_id="lesson-session",
        )
        lessons = load_lessons(str(workspace))
        assert lessons["lessons"], "expected a lesson after a failing shell"
        assert (workspace / ".CodeForge" / "memory" / "lessons.json").is_file()
    finally:
        model.stop()
        close_state_db()


def test_mcp_ignores_loose_mcp_json(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    (home / "mcp.json").write_text(json.dumps({"mcpServers": {"loose": {"command": "node"}}}), encoding="utf-8")
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    session = open_chat_session(
        workspace=str(workspace),
        codeforge_home=str(home),
        llm={"baseUrl": "http://127.0.0.1:9/v1", "model": "scripted-model", "apiKey": "test"},
        connect_mcp=True,
    )
    assert session.mcp_tools == []
    session.close()


def test_budget_continue(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()

    def handler(_body):
        return {"tool_calls": [{"name": "list", "arguments": {"path": "."}}]}

    model = ScriptedModel(handler)
    model.start()
    try:
        session = open_chat_session(
            workspace=str(workspace),
            codeforge_home=str(home),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            connect_mcp=False,
            max_steps=1,
            hard_cap=1,
        )
        first = session.send("keep listing")
        assert first["loopExit"] == "budget"
        assert session.continue_available
        session.close()
    finally:
        model.stop()
        close_state_db()


def test_cancel_and_steer_and_attachments(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    (workspace / "hello.txt").write_text("Hello, World!\n", encoding="utf-8")
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()

    def listing(_body):
        return {"tool_calls": [{"name": "list", "arguments": {"path": "."}}]}

    model = ScriptedModel(listing)
    model.start()
    try:
        session = open_chat_session(
            workspace=str(workspace),
            codeforge_home=str(home),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            connect_mcp=False,
            max_steps=8,
            hard_cap=8,
            on_activity=lambda _ev: session.cancel(),
        )
        cancelled = session.send("keep listing")
        assert cancelled["loopExit"] == "cancelled"
        session.close()
    finally:
        model.stop()
        close_state_db()

    rounds = {"n": 0}

    def steer_handler(body):
        rounds["n"] += 1
        if rounds["n"] == 1:
            return {"tool_calls": [{"name": "read", "arguments": {"path": "hello.txt"}}]}
        blob = json.dumps(body.get("messages") or [])
        assert "prefer the notes" in blob
        return {"content": "steered"}

    model = ScriptedModel(steer_handler)
    model.start()
    try:
        session = open_chat_session(
            workspace=str(workspace),
            codeforge_home=str(home),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            connect_mcp=False,
            on_activity=lambda _ev: session.steer("prefer the notes"),
        )
        session.send("Read hello.txt")
        session.close()
    finally:
        model.stop()
        close_state_db()

    seen = {"blob": ""}

    def attach_handler(body):
        seen["blob"] = json.dumps(body.get("messages") or [])
        return {"content": "saw attachment"}

    model = ScriptedModel(attach_handler)
    model.start()
    try:
        session = open_chat_session(
            workspace=str(workspace),
            codeforge_home=str(home),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            connect_mcp=False,
        )
        session.send("Read the attached file", attachments=["hello.txt"])
        assert "hello.txt" in seen["blob"]
        assert "Call read on this path" in seen["blob"]
        session.close()
    finally:
        model.stop()
        close_state_db()


def test_skill_catalog_on_tool_and_body_on_call(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    skill_dir = workspace / ".CodeForge" / "skills"
    skill_dir.mkdir(parents=True)
    (skill_dir / "workspace-marker.md").write_text(
        "---\nname: workspace-marker\ndescription: Workspace skill used by the SDK test.\n---\n\nWORKSPACE_SKILL_BODY_MARKER\n",
        encoding="utf-8",
    )
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    rounds: list[dict] = []

    def handler(body):
        rounds.append(body)
        if len(rounds) == 1:
            return {"tool_calls": [{"name": "skill", "arguments": {"name": "workspace-marker"}}]}
        return {"content": "loaded skill"}

    model = ScriptedModel(handler)
    model.start()
    try:
        session = open_chat_session(
            workspace=str(workspace),
            codeforge_home=str(home),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            connect_mcp=False,
        )
        session.send("Load the workspace skill")
        first_tools = json.dumps(rounds[0].get("tools") or [])
        assert "workspace-marker" in first_tools
        assert "review" in first_tools
        assert "Available skills:" in first_tools
        assert "WORKSPACE_SKILL_BODY_MARKER" not in json.dumps(rounds[0].get("messages") or [])
        assert "WORKSPACE_SKILL_BODY_MARKER" in json.dumps(rounds[1].get("messages") or [])
        session.close()
    finally:
        model.stop()
        close_state_db()


def test_wheel_ships_builtin_skills(tmp_path: Path) -> None:
    isolated = tmp_path / "src"
    shutil.copytree(Path(__file__).resolve().parents[1], isolated, ignore=shutil.ignore_patterns(".pytest_cache", "__pycache__", "tests"))
    wheel_dir = tmp_path / "wheel"
    wheel_dir.mkdir()
    built = subprocess.run(
        [sys.executable, "-m", "pip", "wheel", str(isolated), "--no-deps", "--no-build-isolation", "-w", str(wheel_dir)],
        check=False,
        capture_output=True,
        text=True,
    )
    assert built.returncode == 0, built.stdout + built.stderr
    wheels = list(wheel_dir.glob("*.whl"))
    assert wheels, "pip wheel produced no archive"
    with zipfile.ZipFile(wheels[0]) as archive:
        names = archive.namelist()
    assert any(name.endswith("resources/skills/review.md") for name in names)
    assert any(name.endswith("contract/agent-tools.json") for name in names)


def test_skill_review_does_not_resolve_to_review_bugbot(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    rounds: list[dict] = []

    def handler(body):
        rounds.append(body)
        if len(rounds) == 1:
            return {"tool_calls": [{"name": "skill", "arguments": {"name": "review"}}]}
        return {"content": "loaded review"}

    model = ScriptedModel(handler)
    model.start()
    try:
        session = open_chat_session(
            workspace=str(workspace),
            codeforge_home=str(home),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            connect_mcp=False,
        )
        session.send("Load the review skill")
        second = json.dumps(rounds[1].get("messages") or [])
        assert "# Skill: review" in second
        assert "# Review" in second
        assert "# Skill: review-bugbot" not in second
        session.close()
    finally:
        model.stop()
        close_state_db()


def test_submit_and_exit_closes_after_write(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    rounds = {"n": 0}

    def handler(body):
        rounds["n"] += 1
        if rounds["n"] == 1:
            return {"tool_calls": [{"name": "write", "arguments": {"path": "done.txt", "content": "ok\n"}}]}
        if rounds["n"] == 2:
            return {"content": "finished in prose"}
        if rounds["n"] == 3:
            return {
                "tool_calls": [
                    {"name": "set_verify_command", "arguments": {"none": "plain directory"}},
                    {"name": "submit_and_exit", "arguments": {"summary": "wrote done.txt", "verified": True}},
                ]
            }
        raise AssertionError("submit_and_exit should have closed the turn")

    model = ScriptedModel(handler)
    model.start()
    try:
        result = run_agent(
            workspace=str(workspace),
            task="write done.txt",
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            max_steps=6,
            hard_cap=6,
        )
        assert result["loopExit"] == "done"
        assert result["reply"] == "wrote done.txt"
        assert (workspace / "done.txt").read_text(encoding="utf-8") == "ok\n"
        blob = json.dumps(model.requests)
        assert "no tool named submit_and_exit" not in blob
        assert "Open work remains" in blob
    finally:
        model.stop()
        close_state_db()


def test_two_sessions_keep_separate_homes(tmp_path: Path, monkeypatch) -> None:
    home_a = _home(tmp_path / "a")
    home_b = _home(tmp_path / "b")
    decoy = _home(tmp_path / "decoy")
    ws_a = tmp_path / "ws-a"
    ws_b = tmp_path / "ws-b"
    ws_a.mkdir()
    ws_b.mkdir()
    (ws_a / "hello.txt").write_text("Hello, World!\n", encoding="utf-8")
    (ws_b / "hello.txt").write_text("Hello, World!\n", encoding="utf-8")
    monkeypatch.setenv("CODEFORGE_HOME", str(decoy))
    close_state_db()

    def handler(body):
        messages = body.get("messages") or []
        user = ""
        for msg in reversed(messages):
            if msg.get("role") == "user":
                user = str(msg.get("content") or "")
                break
        tools = [msg for msg in messages if msg.get("role") == "tool"]
        if "alpha.txt" in user and not tools:
            return {"tool_calls": [{"name": "write", "arguments": {"path": "alpha.txt", "content": "A\n"}}]}
        if "beta.txt" in user and not tools:
            return {"tool_calls": [{"name": "write", "arguments": {"path": "beta.txt", "content": "B\n"}}]}
        if tools and "submit_and_exit" not in json.dumps(messages):
            return {
                "tool_calls": [
                    {"name": "set_verify_command", "arguments": {"none": "plain directory"}},
                    {"name": "submit_and_exit", "arguments": {"summary": "wrote file", "verified": True}},
                ]
            }
        return {"content": "wrote file"}

    model = ScriptedModel(handler)
    model.start()
    try:
        session_a = open_chat_session(
            workspace=str(ws_a),
            codeforge_home=str(home_a),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test", "provider": "openai"},
            connect_mcp=False,
        )
        session_b = open_chat_session(
            workspace=str(ws_b),
            codeforge_home=str(home_b),
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test", "provider": "openai"},
            connect_mcp=False,
        )
        assert session_a.session_id
        assert session_b.session_id
        assert session_a.session_id != session_b.session_id
        turn_a = session_a.send("Write alpha.txt with A")
        turn_b = session_b.send("Write beta.txt with B")
        assert turn_a["loopExit"] != "error"
        assert turn_b["loopExit"] != "error"
        assert (ws_a / "alpha.txt").read_text(encoding="utf-8") == "A\n"
        assert (ws_b / "beta.txt").read_text(encoding="utf-8") == "B\n"
        assert not (ws_a / "beta.txt").exists()
        assert not (ws_b / "alpha.txt").exists()
        assert (home_a / "ai" / "state.db").is_file()
        assert (home_b / "ai" / "state.db").is_file()
        assert not (decoy / "ai" / "state.db").exists()
        assert any(row["id"] == session_a.session_id for row in session_a.list_sessions())
        assert any(row["id"] == session_b.session_id for row in session_b.list_sessions())
        assert not any(row["id"] == session_b.session_id for row in session_a.list_sessions())
        session_a.close()
        session_b.close()
    finally:
        model.stop()
        close_state_db()


def test_llm_timeout_default_covers_long_generations(monkeypatch) -> None:
    from codeforge_harness.llm import llm_timeout_sec

    monkeypatch.delenv("CODEFORGE_LLM_TIMEOUT_SEC", raising=False)
    assert llm_timeout_sec() >= 600


def test_bundled_skills_match_repo() -> None:
    repo = Path(__file__).resolve().parents[3] / "resources" / "skills"
    bundled = Path(__file__).resolve().parents[1] / "codeforge_harness" / "resources" / "skills"
    repo_files = sorted(p.name for p in repo.glob("*.md"))
    bundled_files = sorted(p.name for p in bundled.glob("*.md"))
    assert repo_files == bundled_files
    for name in repo_files:
        assert (repo / name).read_text(encoding="utf-8") == (bundled / name).read_text(encoding="utf-8")


def _catalog_names() -> list[str]:
    path = Path(__file__).resolve().parents[3] / "contract" / "agent-tools.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    return [row["function"]["name"] for row in data]


def test_every_catalog_tool_has_a_handler(tmp_path: Path, monkeypatch) -> None:
    from codeforge_harness.tools import ToolHost

    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    (workspace / "hello.txt").write_text("Hello, World!\n", encoding="utf-8")
    subprocess.run(["git", "init"], cwd=workspace, check=True, capture_output=True)
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    host = ToolHost(str(workspace), session_id="s1", mode="agent")
    missing = []
    for name in _catalog_names():
        out = host.execute(name, {})
        if "no tool named" in out:
            missing.append(name)
    assert missing == [], f"handlers missing: {missing}"


def test_git_status_reads_porcelain(tmp_path: Path, monkeypatch) -> None:
    from codeforge_harness.tools import ToolHost

    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    (workspace / "a.txt").write_text("a\n", encoding="utf-8")
    subprocess.run(["git", "init"], cwd=workspace, check=True, capture_output=True)
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    host = ToolHost(str(workspace), mode="agent")
    out = host.execute("git_status", {})
    assert "no tool named" not in out
    assert "a.txt" in out or "##" in out


def test_search_history_reads_sessions(tmp_path: Path, monkeypatch) -> None:
    from codeforge_harness.sessions import SessionStore
    from codeforge_harness.tools import ToolHost

    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    store = SessionStore()
    first = store.create(task="alpha history token", workspace=str(workspace))
    store.append_message(first["id"], "user", "alpha history token")
    second = store.create(task="beta other", workspace=str(workspace))
    store.append_message(second["id"], "user", "beta other")
    host = ToolHost(str(workspace), mode="agent")
    out = host.execute("search_history", {"query": "alpha"})
    assert first["id"] in out
    close_state_db()


def test_run_agent_refuses_submit_without_writes(tmp_path: Path, monkeypatch) -> None:
    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    close_state_db()
    rounds = {"n": 0}

    def handler(body):
        rounds["n"] += 1
        if rounds["n"] == 1:
            return {"tool_calls": [{"name": "submit_and_exit", "arguments": {"summary": "nothing written", "verified": True}}]}
        blob = json.dumps(body.get("messages") or [])
        assert "no files were written" in blob
        return {"content": "still working"}

    model = ScriptedModel(handler)
    model.start()
    try:
        result = run_agent(
            workspace=str(workspace),
            task="do the feature",
            llm={"baseUrl": model.base_url, "model": "scripted-model", "apiKey": "test"},
            max_steps=4,
            hard_cap=4,
        )
        assert result["reply"] != "nothing written"
        assert "no files were written" in json.dumps(model.requests)
    finally:
        model.stop()
        close_state_db()


def test_read_matches_node_numbered_file_header(tmp_path: Path, monkeypatch) -> None:
    from codeforge_harness.tools import ToolHost

    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    (workspace / "hello.txt").write_text("Hello, World!\n", encoding="utf-8")
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    host = ToolHost(str(workspace), session_id="s1", mode="agent")
    out = host.execute("read", {"path": "hello.txt"})
    assert out.startswith("FILE hello.txt lines 1-2/2")
    assert "   1|Hello, World!" in out
    assert "(end of file" in out


def test_existing_test_assertion_change_is_refused(tmp_path: Path, monkeypatch) -> None:
    from codeforge_harness.tools import ToolHost

    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    tests = workspace / "tests"
    tests.mkdir(parents=True)
    target = tests / "CartTests.cs"
    target.write_text("Assert.Equal(1, n);\n", encoding="utf-8")
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    host = ToolHost(str(workspace), session_id="s1", mode="agent")
    host.execute("read", {"path": "tests/CartTests.cs"})
    out = host.execute(
        "edit",
        {"path": "tests/CartTests.cs", "old_string": "Assert.Equal(1, n);", "new_string": "Assert.Equal(2, n);"},
    )
    assert "assertion changed or disappeared" in out
    assert target.read_text(encoding="utf-8") == "Assert.Equal(1, n);\n"


def test_announced_tools_hide_apply_patch_when_weak(tmp_path: Path, monkeypatch) -> None:
    from codeforge_harness.tool_surface import announced_tool_names

    home = _home(tmp_path)
    workspace = tmp_path / "ws"
    workspace.mkdir()
    monkeypatch.setenv("CODEFORGE_HOME", str(home))
    names = announced_tool_names(
        mode="agent",
        workspace=str(workspace),
        weak=True,
        tool_groups=None,
        mcp_available=False,
        chat_session=False,
        model="qwen4-35b",
    )
    assert "git_status" not in names
    assert "read" in names
    assert "browser_navigate" in names
    assert "apply_patch" not in names
    assert "delegate_task" not in names
    strong = announced_tool_names(
        mode="agent",
        workspace=str(workspace),
        weak=False,
        tool_groups=["git"],
        mcp_available=False,
        chat_session=True,
        model="qwen4-35b",
    )
    assert "git_status" in strong
    assert "apply_patch" in strong
    assert "delegate_task" in strong
