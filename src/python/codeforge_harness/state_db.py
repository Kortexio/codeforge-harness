"""SQLite state.db with FTS5, WAL, and busy timeout. Shared with Node and .NET."""

from __future__ import annotations

import sqlite3
import threading
from pathlib import Path

from .paths import contract_dir, ensure_home_layout, state_db_file

_POOL: dict[str, sqlite3.Connection] = {}
_LOCK = threading.Lock()


def _schema_sql() -> str:
    path = contract_dir() / "state-db.sql"
    return path.read_text(encoding="utf-8")


def close_state_db() -> None:
    with _LOCK:
        for conn in _POOL.values():
            conn.close()
        _POOL.clear()


def get_state_db() -> sqlite3.Connection:
    ensure_home_layout()
    file = str(state_db_file())
    with _LOCK:
        existing = _POOL.get(file)
        if existing is not None:
            return existing
        Path(file).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(file, timeout=5.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA busy_timeout=5000")
        conn.execute("PRAGMA foreign_keys=ON")
        version = int(conn.execute("PRAGMA user_version").fetchone()[0])
        if version < 9:
            try:
                conn.executescript(_schema_sql())
            except sqlite3.OperationalError as err:
                if "fts5" in str(err).lower() or "no such module" in str(err).lower():
                    raise RuntimeError("NotRun: SQLite FTS5 is required for state.db") from err
                raise
            conn.execute("PRAGMA user_version=9")
            conn.commit()
        # Probe FTS5 even when the file already exists.
        conn.execute("SELECT 1 FROM sessions_fts LIMIT 1")
        _POOL[file] = conn
        return conn


def search_sessions(query: str, workspace: str | None = None, limit: int = 8) -> list[dict[str, str]]:
    q = query.strip()
    if not q:
        return []
    match = " ".join(part for part in q.replace('"', " ").split() if part)
    if not match:
        return []
    conn = get_state_db()
    rows = conn.execute(
        """
        SELECT s.id AS session_id, s.title AS title, s.updated_at AS updated_at, s.workspace AS workspace
        FROM sessions_fts
        JOIN sessions s ON s.id = sessions_fts.session_id
        WHERE sessions_fts MATCH ?
        ORDER BY s.updated_at DESC
        LIMIT ?
        """,
        (match, max(limit * 4, limit)),
    ).fetchall()
    hits: list[dict[str, str]] = []
    for row in rows:
        ws = row["workspace"]
        if workspace and ws and Path(ws).resolve() != Path(workspace).resolve():
            continue
        hits.append(
            {
                "sessionId": row["session_id"],
                "title": row["title"] or "",
                "updatedAt": row["updated_at"] or "",
            }
        )
        if len(hits) >= limit:
            break
    return hits


def count_sessions(workspace: str | None = None) -> int:
    conn = get_state_db()
    if not workspace:
        row = conn.execute("SELECT count(*) AS n FROM sessions").fetchone()
        return int(row["n"] if row else 0)
    rows = conn.execute("SELECT workspace FROM sessions").fetchall()
    n = 0
    target = Path(workspace).resolve()
    for row in rows:
        ws = row["workspace"]
        if ws and Path(ws).resolve() == target:
            n += 1
        elif not ws:
            continue
    return n
