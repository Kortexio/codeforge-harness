"""Disk layout shared with the Node harness."""

from __future__ import annotations

import hashlib
import os
from pathlib import Path

from .session_context import current_session


def home_root() -> Path:
    ctx = current_session()
    if ctx and ctx.home.strip():
        return Path(ctx.home)
    env = os.environ.get("CODEFORGE_HOME", "").strip()
    if env:
        return Path(env)
    return Path.home() / ".CodeForge"


def catalog_home() -> Path:
    return Path.home() / ".CodeForge"


def model_profile_home() -> Path:
    env = os.environ.get("CODEFORGE_MODEL_PROFILE_HOME", "").strip()
    if env:
        return Path(env)
    return catalog_home()


def workspace_hash(workspace: str) -> str:
    key = workspace.replace("\\", "/").lower()
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]


def ai_dir() -> Path:
    return home_root() / "ai"


def settings_file() -> Path:
    return ai_dir() / "settings.json"


def prefs_file() -> Path:
    return ai_dir() / "prefs.json"


def secrets_file() -> Path:
    return ai_dir() / "secrets.json"


def state_db_file() -> Path:
    return ai_dir() / "state.db"


def sessions_dir() -> Path:
    return ai_dir() / "sessions"


def session_dir(session_id: str) -> Path:
    return sessions_dir() / session_id


def session_wiki_dir(session_id: str) -> Path:
    return session_dir(session_id) / "wiki"


def project_memory_dir(workspace: str | None) -> Path:
    if workspace:
        return Path(workspace) / ".CodeForge" / "memory"
    return ai_dir() / "memory" / "default"


def oracle_file(workspace: str) -> Path:
    return Path(workspace) / ".CodeForge" / "oracle.json"


def ensure_home_layout() -> None:
    root = home_root()
    for rel in (
        "ai/sessions",
        "ai/artifacts",
        "ai/traces",
        "ai/policies",
        "ai/memory",
        "ai/model-profiles",
        "skills",
        "rules",
        "hooks",
        "agents",
        "automations",
        "code-index",
        "model-cache",
    ):
        (root / rel).mkdir(parents=True, exist_ok=True)


def package_root() -> Path:
    return Path(__file__).resolve().parent


def contract_dir() -> Path:
    return package_root() / "contract"


def skills_dir() -> Path:
    return package_root() / "resources" / "skills"
