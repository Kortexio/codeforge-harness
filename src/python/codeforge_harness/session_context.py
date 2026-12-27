"""Per-session runtime for in-process multi-user / multi-session hosts."""

from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Iterator


@dataclass
class SessionContext:
    home: str
    workspace: str | None = None
    session_id: str | None = None


_CTX: ContextVar[SessionContext | None] = ContextVar("codeforge_session", default=None)


def current_session() -> SessionContext | None:
    return _CTX.get()


@contextmanager
def session_scope(
    home: str,
    workspace: str | None = None,
    session_id: str | None = None,
) -> Iterator[SessionContext]:
    ctx = SessionContext(home=home, workspace=workspace, session_id=session_id)
    token = _CTX.set(ctx)
    try:
        yield ctx
    finally:
        _CTX.reset(token)
