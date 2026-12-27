"""Structural mutation gates matching the Node harness."""

from __future__ import annotations

import re
from pathlib import Path

READ_WHOLE_FILE_MAX_CHARS = 100_000


def is_test_file_path(path_arg: str) -> bool:
    p = str(path_arg or "").replace("\\", "/")
    return bool(
        re.search(r"/tests?/", p, re.I)
        or re.search(r"\.(tests?|spec)\.[^.]+$", p, re.I)
        or re.search(r"[\\/][^/]*Tests?[\\/]", p, re.I)
        or re.search(r"[\\/][^/]*Test\.[^/]+$", p, re.I)
    )


def is_assertion_line(trimmed: str) -> bool:
    if not trimmed or re.match(r"^(\/\/|#(?!\[)|\*|<!--|--|;)", trimmed):
        return False
    return bool(
        re.search(r"\bassert\w*!?\s*[(.]", trimmed, re.I)
        or re.match(r"^assert\s+\S", trimmed)
        or re.search(r"\bexpect\s*\(", trimmed)
        or re.search(r"\bt\.(?:Error|Errorf|Fatal|Fatalf)\s*\(", trimmed)
        or re.search(r"\.\s*(?:should|must)\w*\b", trimmed, re.I)
    )


def missing_assertions(before: str, after: str) -> list[str]:
    def counts(text: str) -> dict[str, int]:
        out: dict[str, int] = {}
        for line in text.splitlines():
            trimmed = line.strip()
            if not is_assertion_line(trimmed):
                continue
            out[trimmed] = out.get(trimmed, 0) + 1
        return out

    prior = counts(before)
    nxt = counts(after)
    missing: list[str] = []
    for line, count in prior.items():
        gone = count - nxt.get(line, 0)
        missing.extend([line] * gone)
    return missing


def existing_test_mutation_refusal(*, enabled: bool, tool: str, path: str, existed_at_turn_start: bool) -> str | None:
    if not enabled or tool not in {"delete", "rename"}:
        return None
    if not is_test_file_path(path) and not is_test_file_path("/" + path.replace("\\", "/")):
        return None
    if not existed_at_turn_start:
        return None
    return (
        f"Not applied: {path} is a test file that existed before this turn, and its tests are part of the spec. "
        "Keep the file. Fix the source so its tests pass; you may add tests to it or follow a rename you made in the source."
    )


def assertion_edit_refusal(path: str, missing: list[str]) -> str | None:
    if not missing:
        return None
    shown = "\n".join(f"  {line}" for line in missing[:4])
    more = f"\n  …{len(missing) - 4} more" if len(missing) > 4 else ""
    return (
        f"Not applied: {path} already existed, and an assertion changed or disappeared:\n"
        f"{shown}{more}\n"
        "Existing assertions stay. Fix the source so they pass, or add a new test. Do not change assertions to make the suite pass."
    )


def format_read(path: str, text: str, start_line: int | None = None, limit: int | None = None) -> str:
    if text.startswith("\ufeff"):
        text = text[1:]
    lines = re.split(r"\r?\n", text)
    total = len(lines)
    explicit = start_line is not None or limit is not None
    if len(text) <= READ_WHOLE_FILE_MAX_CHARS and not explicit:
        body = "\n".join(f"{str(i + 1).rjust(4)}|{line}" for i, line in enumerate(lines))
        return f"FILE {path} lines 1-{total}/{total}\n{body}\n\n(end of file — {total} lines)"
    if not explicit:
        return "\n".join(
            [
                f"FILE {path} exceeds the read cap ({len(text)} characters, {total} lines; cap {READ_WHOLE_FILE_MAX_CHARS}).",
                "The body was not returned.",
                "Call retrieve or search for a symbol, or call read again with startLine and limit for one range.",
            ]
        )
    start = max(1, int(start_line or 1))
    take = max(1, int(limit or total))
    frm = min(len(lines), start - 1)
    slice_lines = lines[frm : frm + take]
    body = "\n".join(f"{str(frm + i + 1).rjust(4)}|{line}" for i, line in enumerate(slice_lines))
    shown_end = frm + len(slice_lines)
    shown_start = frm + 1 if slice_lines else start
    tail = f"\n\n(end of file — {total} lines)" if shown_end >= total else f"\n\n(lines {shown_start}-{shown_end} of {total})"
    return f"FILE {path} lines {shown_start}-{shown_end}/{total}\n{body}{tail}"


def apply_edit_preview(before: str, old: str, new: str, replace_all: bool) -> str | None:
    if not old or old not in before:
        return None
    return before.replace(old, new) if replace_all else before.replace(old, new, 1)


def path_existed(workspace: Path, rel: str) -> bool:
    try:
        return (workspace / rel).is_file()
    except OSError:
        return False
