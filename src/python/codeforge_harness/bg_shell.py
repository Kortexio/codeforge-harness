"""Background shell jobs + await_shell."""

from __future__ import annotations

import re
import subprocess
import threading
import time
from typing import Any

_JOBS: dict[str, dict[str, Any]] = {}
_SEQ = 0
_LOCK = threading.Lock()


def _clip(text: str, max_len: int = 80_000) -> str:
    return text if len(text) <= max_len else text[:max_len] + f"\n…[clipped {len(text) - max_len} chars]"


def start_bg_shell(command: str, cwd: str) -> dict[str, Any]:
    global _SEQ
    with _LOCK:
        _SEQ += 1
        job_id = f"bg-{_SEQ}-{int(time.time()):x}"
    job: dict[str, Any] = {
        "id": job_id,
        "command": command,
        "cwd": cwd,
        "startedAt": time.time(),
        "done": False,
        "exitCode": None,
        "stdout": "",
        "stderr": "",
        "error": None,
    }
    _JOBS[job_id] = job
    proc = subprocess.Popen(
        command,
        cwd=cwd,
        shell=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    job["pid"] = proc.pid

    def pump(stream, key: str) -> None:
        try:
            assert stream is not None
            for chunk in iter(stream.readline, ""):
                job[key] = _clip(job[key] + chunk)
        except OSError:
            pass

    def wait() -> None:
        try:
            code = proc.wait()
            job["exitCode"] = code
        except OSError as err:
            job["error"] = str(err)
            job["exitCode"] = 1
        job["done"] = True

    threading.Thread(target=pump, args=(proc.stdout, "stdout"), daemon=True).start()
    threading.Thread(target=pump, args=(proc.stderr, "stderr"), daemon=True).start()
    threading.Thread(target=wait, daemon=True).start()
    return job


def format_bg_start(job: dict[str, Any]) -> str:
    return "\n".join(
        [
            f"Background shell started: {job['id']}",
            f"cwd: {job['cwd']}",
            f"command: {job['command']}",
            f'Use await_shell with id="{job["id"]}" to poll or wait for a pattern.',
        ]
    )


def await_bg_shell(job_id: str, *, pattern: str | None = None, block_until_ms: int | None = None) -> str:
    job = _JOBS.get(job_id)
    if not job:
        return f'Error: unknown background job "{job_id}"'
    timeout = min(7_140_000, max(0, int(block_until_ms if block_until_ms is not None else 30_000))) / 1000.0
    deadline = time.time() + timeout
    rx = None
    if pattern:
        try:
            rx = re.compile(pattern, re.M)
        except re.error:
            return f"Error: invalid pattern: {pattern}"
    while time.time() < deadline:
        out = job["stdout"] + (("\n" + job["stderr"]) if job["stderr"] else "")
        if rx and rx.search(out):
            return _clip(f"matched pattern\nexit {job['exitCode'] if job['exitCode'] is not None else '?'}\n{out}", 24_000)
        if job["done"]:
            extra = f"\n{job['error']}" if job.get("error") else ""
            return _clip(f"exit {job['exitCode'] if job['exitCode'] is not None else '?'}{extra}\n{out}", 24_000)
        time.sleep(0.2)
    out = job["stdout"] + (("\n" + job["stderr"]) if job["stderr"] else "")
    return _clip(f"still running after {int(timeout * 1000)}ms\npartial:\n{out or '(no output yet)'}", 24_000)


def get_bg_job(job_id: str) -> dict[str, Any] | None:
    return _JOBS.get(job_id)
