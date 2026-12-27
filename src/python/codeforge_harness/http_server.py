"""HTTP surface: health, runs, sessions, settings."""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlparse
from uuid import uuid4

from .chat import ChatSession, open_chat_session
from .loop import run_agent
from .settings import Settings

_JOBS: dict[str, dict[str, Any]] = {}
_SESSIONS: dict[str, ChatSession] = {}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:  # noqa: A003
        return

    def _read(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        return json.loads(raw.decode("utf-8") or "{}")

    def _send(self, status: int, body: Any) -> None:
        data = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/health":
            self._send(200, {"ok": True})
            return
        if path == "/v1/settings":
            self._send(200, Settings().get_state())
            return
        if path.startswith("/v1/runs/"):
            job = _JOBS.get(path.rsplit("/", 1)[-1])
            self._send(200 if job else 404, job or {"error": "run not found"})
            return
        if path.startswith("/v1/sessions/"):
            parts = path.strip("/").split("/")
            session = _SESSIONS.get(parts[2]) if len(parts) >= 3 else None
            if not session:
                self._send(404, {"error": "session not found"})
                return
            self._send(200, {"id": session.session_id, "mode": session.mode, "continueAvailable": session.continue_available})
            return
        self._send(404, {"error": "not found"})

    def do_PUT(self) -> None:  # noqa: N802
        if urlparse(self.path).path == "/v1/settings":
            Settings().save(self._read())
            self._send(200, {"ok": True})
            return
        self._send(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        body = self._read()
        if path == "/v1/runs":
            job_id = str(uuid4())
            _JOBS[job_id] = {"id": job_id, "status": "running"}
            self._send(202, {"id": job_id, "status": "running"})
            try:
                result = run_agent(
                    workspace=body["workspace"],
                    task=body["task"],
                    llm=body["llm"],
                    mode=body.get("mode") or "agent",
                    codeforge_home=body.get("codeforgeHome") or body.get("codeforge_home"),
                )
                _JOBS[job_id] = {"id": job_id, "status": "done", "result": result}
            except Exception as err:  # noqa: BLE001
                _JOBS[job_id] = {"id": job_id, "status": "error", "error": str(err)}
            return
        if path == "/v1/sessions":
            session = open_chat_session(
                workspace=body["workspace"],
                llm=body.get("llm"),
                codeforge_home=body.get("codeforgeHome") or body.get("codeforge_home"),
                connect_mcp=bool(body.get("connectMcp", False)),
            )
            _SESSIONS[session.session_id] = session
            self._send(201, {"id": session.session_id, "mode": session.mode})
            return
        parts = path.strip("/").split("/")
        if len(parts) == 4 and parts[0] == "v1" and parts[1] == "sessions":
            session = _SESSIONS.get(parts[2])
            if not session:
                self._send(404, {"error": "session not found"})
                return
            action = parts[3]
            if action == "send":
                result = session.send(str(body.get("text") or ""), body.get("attachments"))
                self._send(200, result)
                return
            if action == "cancel":
                session.cancel()
                self._send(200, {"ok": True})
                return
            if action == "steer":
                session.steer(str(body.get("note") or ""))
                self._send(200, {"ok": True})
                return
            if action == "continue":
                self._send(200, session.continue_turn())
                return
        self._send(404, {"error": "not found"})


def serve(host: str = "127.0.0.1", port: int = 8788) -> ThreadingHTTPServer:
    return ThreadingHTTPServer((host, port), Handler)
