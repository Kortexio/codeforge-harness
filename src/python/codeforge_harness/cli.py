"""CLI for the Python SDK."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from .chat import open_chat_session
from .http_server import serve
from .loop import run_agent
from .sessions import SessionStore
from .settings import Settings
from .state_db import close_state_db


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="codeforge-harness-py")
    sub = parser.add_subparsers(dest="cmd", required=True)
    run = sub.add_parser("run")
    run.add_argument("--workspace", required=True)
    run.add_argument("--task", required=True)
    run.add_argument("--base-url", required=True)
    run.add_argument("--model", required=True)
    run.add_argument("--api-key", default="")
    run.add_argument("--home")
    run.add_argument("--max-steps", type=int, default=30)
    run.add_argument("--hard-cap", type=int, default=100)
    run.add_argument("--out")
    run.add_argument("--weak", default="on")
    run.add_argument("--mode", default="agent")
    chat = sub.add_parser("chat")
    chat.add_argument("--workspace", required=True)
    chat.add_argument("--text", required=True)
    chat.add_argument("--home")
    settings = sub.add_parser("settings")
    parity_tools = sub.add_parser("parity-tools")
    parity_tools.add_argument("--workspace", required=True)
    parity_tools.add_argument("--mode", default="agent")
    parity_tools.add_argument("--weak", default="on")
    parity_tools.add_argument("--chat", action="store_true")
    parity_tools.add_argument("--home")
    parity = sub.add_parser("parity-write")
    parity.add_argument("--home", required=True)
    parity.add_argument("--workspace", required=True)
    parity.add_argument("--title", default="ParityPythonTitle")
    http = sub.add_parser("serve")
    http.add_argument("--host", default="127.0.0.1")
    http.add_argument("--port", type=int, default=8788)
    args = parser.parse_args(argv)
    if args.cmd == "run":
        api_key = args.api_key or os.environ.get("CODEFORGE_API_KEY", "")
        result = run_agent(
            workspace=args.workspace,
            task=args.task,
            llm={"baseUrl": args.base_url, "model": args.model, "apiKey": api_key},
            max_steps=args.max_steps,
            hard_cap=args.hard_cap,
            codeforge_home=args.home,
            mode=args.mode,
            weak=str(args.weak) != "off",
        )
        payload = json.dumps(result, indent=2)
        if args.out:
            Path(args.out).write_text(payload, encoding="utf-8")
        print(payload)
        return 0 if result.get("loopExit") == "done" else 1
    if args.cmd == "chat":
        session = open_chat_session(workspace=args.workspace, codeforge_home=args.home, connect_mcp=False)
        result = session.send(args.text)
        session.close()
        print(json.dumps(result, indent=2))
        return 0 if result.get("loopExit") == "done" else 1
    if args.cmd == "settings":
        print(json.dumps(Settings().get_state(), indent=2))
        return 0
    if args.cmd == "parity-tools":
        from .tool_surface import announced_tool_names

        if args.home:
            os.environ["CODEFORGE_HOME"] = args.home
        names = sorted(
            announced_tool_names(
                mode=args.mode,
                workspace=args.workspace,
                weak=str(args.weak) != "off",
                tool_groups=None,
                mcp_available=False,
                chat_session=bool(args.chat),
            )
        )
        print(json.dumps(names))
        return 0
    if args.cmd == "parity-write":
        os.environ["CODEFORGE_HOME"] = args.home
        close_state_db()
        settings = Settings()
        settings.open()
        settings.save(
            {
                "servers": [
                    {
                        "id": "parity-py",
                        "name": "Parity Python",
                        "kind": "openai",
                        "baseUrl": "http://127.0.0.1:9/v1",
                        "models": ["parity-model"],
                        "enabled": True,
                        "apiKey": "parity-python-key",
                    }
                ],
                "activeServerId": "parity-py",
                "activeModel": "parity-model",
                "mcpServers": [],
            }
        )
        store = SessionStore()
        session = store.create(task=args.title, model="parity-model", server="parity-py", workspace=args.workspace)
        store.rename(session["id"], args.title)
        store.append_message(session["id"], "user", args.title)
        print(json.dumps({"sessionId": session["id"], "title": args.title}))
        close_state_db()
        return 0
    if args.cmd == "serve":
        httpd = serve(args.host, args.port)
        print(f"codeforge-harness python listening on http://{args.host}:{args.port}")
        httpd.serve_forever()
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
