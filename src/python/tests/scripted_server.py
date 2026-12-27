"""Local OpenAI-compatible scripted model for deterministic tests."""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from typing import Any, Callable


class ScriptedModel:
    def __init__(self, handler: Callable[[dict[str, Any]], dict[str, Any]]) -> None:
        self.handler = handler
        self.requests: list[dict[str, Any]] = []
        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, format: str, *args: Any) -> None:  # noqa: A003
                return

            def do_POST(self) -> None:  # noqa: N802
                length = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
                outer.requests.append(body)
                step = outer.handler(body)
                tool_calls = []
                for i, call in enumerate(step.get("tool_calls") or []):
                    args = call.get("arguments") or {}
                    tool_calls.append(
                        {
                            "id": call.get("id") or f"call_{i}",
                            "type": "function",
                            "function": {
                                "name": call["name"],
                                "arguments": args if isinstance(args, str) else json.dumps(args),
                            },
                        }
                    )
                payload = {
                    "id": "scripted",
                    "choices": [
                        {
                            "index": 0,
                            "message": {
                                "role": "assistant",
                                "content": step.get("content") or "",
                                **({"tool_calls": tool_calls} if tool_calls else {}),
                            },
                            "finish_reason": step.get("finish_reason") or ("tool_calls" if tool_calls else "stop"),
                        }
                    ],
                    "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
                }
                data = json.dumps(payload).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.thread = Thread(target=self.httpd.serve_forever, daemon=True)

    @property
    def base_url(self) -> str:
        host, port = self.httpd.server_address[:2]
        return f"http://{host}:{port}/v1"

    def start(self) -> None:
        self.thread.start()

    def stop(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()
