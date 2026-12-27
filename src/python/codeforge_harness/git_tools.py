"""Git tools matching Node gitTools.ts."""

from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Any


def _git(workspace: Path, args: list[str]) -> str:
    proc = subprocess.run(
        ["git", *args],
        cwd=workspace,
        capture_output=True,
        text=True,
        timeout=60,
    )
    text = (proc.stdout or proc.stderr or "").strip()
    if proc.returncode != 0 and not text:
        raise RuntimeError(f"git {' '.join(args)} failed")
    if proc.returncode != 0:
        raise RuntimeError(text)
    return text or "(empty)"


def git_status(workspace: Path) -> str:
    return _git(workspace, ["status", "--short", "--branch"])


def git_diff(workspace: Path, path_filter: str | None = None) -> str:
    stat_args = ["diff", "--stat"]
    full_args = ["diff"]
    if path_filter:
        stat_args.extend(["--", path_filter])
        full_args.extend(["--", path_filter])
    stat = _git(workspace, stat_args)
    full = _git(workspace, full_args)
    clipped = full[:15000] + "\n…[truncated]" if len(full) > 15000 else full
    return f"{stat}\n\n{clipped}"


def git_log(workspace: Path, count: int = 10) -> str:
    n = min(50, max(1, int(count or 10)))
    return _git(workspace, ["log", f"-{n}", "--oneline", "--decorate"])


def git_commit_msg(workspace: Path) -> str:
    status = git_status(workspace)
    diff = _git(workspace, ["diff", "--stat", "HEAD"])
    files = []
    for line in status.splitlines():
        if not line or line.startswith("##"):
            continue
        files.append(line[3:].strip() if len(line) > 3 else line.strip())
    files = files[:8]
    scope = (files[0].replace("\\", "/").split("/")[0] if files else "repo")
    if len(files) == 1:
        summary = f"update {files[0]}"
    elif files:
        summary = f"update {len(files)} files in {scope}"
    else:
        summary = "update project"
    return "\n".join(
        [
            "Suggested commit message:",
            "",
            f"chore({scope}): {summary}",
            "",
            "Based on:",
            status,
            "",
            diff[:2000],
        ]
    )


def git_blame(workspace: Path, file_path: str, start: int | None = None, end: int | None = None) -> str:
    args = ["blame", "--line-porcelain"]
    if start is not None:
        args.extend(["-L", f"{start},{end or start}"])
    args.extend(["--", file_path])
    out = _git(workspace, args)
    return out[:12000] + "\n…[truncated]" if len(out) > 12000 else out


def git_conflicts(workspace: Path, path_filter: str | None = None) -> str:
    status = _git(workspace, ["status", "--short"])
    unmerged = []
    for line in status.splitlines():
        if len(line) >= 3 and line[:2] in {"UU", "AA", "DD", "AU", "UA", "DU", "UD"}:
            unmerged.append(line[3:].strip())
    files = unmerged
    if path_filter:
        needle = path_filter.replace("\\", "/")
        files = [p for p in files if needle in p.replace("\\", "/")]
    if not files:
        try:
            grep = _git(workspace, ["grep", "-l", "^<<<<<<<", "--", path_filter or "."])
            files = [] if grep == "(empty)" else [x for x in grep.splitlines() if x]
        except RuntimeError:
            files = []
    if not files:
        return "No merge conflicts detected."
    parts = [f"Conflict files ({len(files)}):"]
    for file in files[:12]:
        full = Path(file) if Path(file).is_absolute() else workspace / file
        try:
            content = full.read_text(encoding="utf-8")
        except OSError as err:
            parts.append(f"\n## {file}\n(error: {err})")
            continue
        parts.append(f"\n## {file}")
        parts.append(content[:3000])
    return "\n".join(parts)


def git_add(workspace: Path, paths: list[str] | None) -> str:
    args = ["add"]
    if paths:
        args.extend(["--", *paths])
    else:
        args.append("-A")
    _git(workspace, args)
    staged = ", ".join(paths) if paths else "all changes"
    return f"Staged: {staged}\n\n{git_status(workspace)}"


def git_commit(workspace: Path, message: str) -> str:
    msg = (message or "").strip()
    if not msg:
        return "Error: commit message is required"
    args = ["commit"]
    for part in [p for p in msg.split("\n\n") if p]:
        args.extend(["-m", part])
    try:
        out = _git(workspace, args)
        return f"{out}\n\n{git_status(workspace)}"
    except RuntimeError as err:
        return f"Error: git commit failed: {err}"


def git_push(workspace: Path, *, set_upstream: bool = False, remote: str | None = None, branch: str | None = None) -> str:
    remote_name = remote or "origin"
    args = ["push"]
    if set_upstream:
        args.extend(["-u", remote_name, branch or "HEAD"])
    elif branch:
        args.extend([remote_name, branch])
    try:
        return _git(workspace, args)
    except RuntimeError as err:
        return f"Error: git push failed: {err}"


def gh_pr_create(workspace: Path, args: dict[str, Any]) -> str:
    title = str(args.get("title") or "").strip()
    if not title:
        return "Error: title is required"
    body = str(args.get("body") or "").strip() or title
    cmd = ["gh", "pr", "create", "--title", title, "--body", body]
    if args.get("base"):
        cmd.extend(["--base", str(args.get("base"))])
    if args.get("draft") is True:
        cmd.append("--draft")
    proc = subprocess.run(cmd, cwd=workspace, capture_output=True, text=True, timeout=60)
    text = (proc.stdout or proc.stderr or "").strip()
    if proc.returncode != 0:
        return f"Error: gh pr create failed: {text or proc.returncode}"
    return text or "PR created"
