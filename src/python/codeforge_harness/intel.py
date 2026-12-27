"""Workspace index retrieve and real source analysis for diagnostics/symbols/references/definition."""

from __future__ import annotations

import ast
import hashlib
import json
import re
from pathlib import Path
from typing import Any

CODE_EXT = {".ts", ".tsx", ".js", ".jsx", ".cs", ".py", ".go", ".rs", ".md"}
SKIP_PARTS = {".git", "node_modules", "bin", "obj", "dist", "out", ".vs", "coverage", ".next", "target", ".CodeForge"}


def _iter_code_files(workspace: Path):
    for file in workspace.rglob("*"):
        if not file.is_file() or file.suffix.lower() not in CODE_EXT:
            continue
        if any(part in SKIP_PARTS for part in file.parts):
            continue
        yield file


def _chunk_file(path: Path, workspace: Path) -> list[dict[str, Any]]:
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return []
    lines = text.splitlines()
    rel = path.relative_to(workspace).as_posix()
    chunks: list[dict[str, Any]] = []
    step = 40
    for start in range(0, max(1, len(lines)), step):
        block = lines[start : start + step]
        if not block:
            continue
        chunks.append(
            {
                "path": rel,
                "startLine": start + 1,
                "endLine": start + len(block),
                "text": "\n".join(block),
            }
        )
    return chunks


def ensure_index(workspace: Path) -> list[dict[str, Any]]:
    index_dir = workspace / ".CodeForge" / "code-index"
    index_dir.mkdir(parents=True, exist_ok=True)
    index_file = index_dir / "index.v3.json"
    chunks: list[dict[str, Any]] = []
    entries: list[dict[str, Any]] = []
    for file in _iter_code_files(workspace):
        data = file.read_bytes()
        rel = file.relative_to(workspace).as_posix()
        entries.append(
            {
                "path": rel,
                "hash": hashlib.sha256(data).hexdigest(),
                "mtimeMs": int(file.stat().st_mtime * 1000),
                "size": len(data),
            }
        )
        chunks.extend(_chunk_file(file, workspace))
    payload = {
        "workspace": str(workspace),
        "version": 3,
        "entries": entries,
        "chunks": chunks,
    }
    index_file.write_text(json.dumps(payload), encoding="utf-8")
    return chunks


def retrieve_snippets(workspace: Path, query: str, k: int = 6) -> str:
    q = (query or "").strip()
    if not q:
        return 'No snippets for ""'
    terms = [t.lower() for t in re.findall(r"[A-Za-z_][\w]+", q) if len(t) > 1]
    if not terms:
        terms = [q.lower()]
    chunks = ensure_index(workspace)
    scored: list[tuple[float, dict[str, Any]]] = []
    for chunk in chunks:
        blob = chunk["text"].lower()
        hits = sum(blob.count(term) for term in terms)
        if hits <= 0:
            continue
        scored.append((float(hits), chunk))
    scored.sort(key=lambda row: row[0], reverse=True)
    top = scored[: max(1, min(12, k))]
    if not top:
        return f'No snippets for "{q}"'
    lines = ["### RETRIEVED"]
    for score, hit in top:
        end = hit["endLine"]
        limit = max(1, end - hit["startLine"] + 1)
        lines.append(
            f"#### {hit['path']}:{hit['startLine']}-{end} (lexical score={score:.3f})\n"
            f"```\n{hit['text'][:600]}\n```\n"
            f'→ read {{ path: "{hit["path"]}", startLine: {hit["startLine"]}, limit: {limit} }}'
        )
    return "\n\n".join(lines)


def _py_diagnostics(path: Path, rel: str) -> list[str]:
    try:
        source = path.read_text(encoding="utf-8")
        ast.parse(source, filename=str(path))
        return []
    except SyntaxError as err:
        return [f"{rel}:{err.lineno or 1} [Error] {err.msg}"]
    except OSError as err:
        return [f"{rel}:1 [Error] {err}"]


def diagnostics(workspace: Path, path_filter: str | None = None) -> str:
    lines: list[str] = []
    files = []
    if path_filter:
        target = Path(path_filter)
        full = target if target.is_absolute() else workspace / path_filter
        if full.is_file():
            files = [full]
        else:
            return f"Error: file not found: {path_filter}"
    else:
        files = [f for f in _iter_code_files(workspace) if f.suffix == ".py"]
    for file in files:
        try:
            rel = file.relative_to(workspace).as_posix()
        except ValueError:
            rel = str(file)
        if file.suffix == ".py":
            lines.extend(_py_diagnostics(file, rel))
        elif file.suffix in {".js", ".ts", ".jsx", ".tsx"}:
            text = file.read_text(encoding="utf-8", errors="replace")
            if text.count("{") != text.count("}"):
                lines.append(f"{rel}:1 [Error] unbalanced braces")
        elif file.suffix == ".cs":
            text = file.read_text(encoding="utf-8", errors="replace")
            if text.count("{") != text.count("}"):
                lines.append(f"{rel}:1 [Error] unbalanced braces")
    return "\n".join(lines[:80]) if lines else "No diagnostics"


_SYMBOL_RX = re.compile(
    r"^\s*(?:export\s+)?(?:async\s+)?(?:function|class|def|interface|enum|struct|record)\s+([A-Za-z_][\w]*)"
    r"|^\s*(?:public|private|protected|internal|static|async|\s)+\s+[\w.<>,\[\]?]+\s+([A-Za-z_][\w]*)\s*\("
)


def document_symbols(workspace: Path, rel: str) -> str:
    path = Path(rel) if Path(rel).is_absolute() else workspace / rel
    if not path.is_file():
        return f"Error: file not found: {rel}"
    rows: list[str] = []
    if path.suffix == ".py":
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except SyntaxError as err:
            return f"Error: {err}"
        for node in ast.walk(tree):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                kind = "class" if isinstance(node, ast.ClassDef) else "function"
                rows.append(f"{kind} {node.name} {path.relative_to(workspace).as_posix()}:{node.lineno}")
    else:
        for i, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            match = _SYMBOL_RX.search(line)
            if match:
                name = match.group(1) or match.group(2)
                rows.append(f"symbol {name} {path.relative_to(workspace).as_posix()}:{i}")
    return "\n".join(rows) if rows else "No symbols"


def workspace_symbols(workspace: Path, query: str) -> str:
    needle = (query or "").strip().lower()
    if not needle:
        return "Provide path or query"
    hits: list[str] = []
    for file in _iter_code_files(workspace):
        block = document_symbols(workspace, str(file.relative_to(workspace)))
        for line in block.splitlines():
            if needle in line.lower():
                hits.append(line)
                if len(hits) >= 40:
                    return "\n".join(hits)
    return "\n".join(hits) if hits else "No symbols"


def _ident_at(path: Path, line: int, character: int) -> str | None:
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    if line < 1 or line > len(lines):
        return None
    text = lines[line - 1]
    col = max(0, min(len(text), character))
    left = col
    while left > 0 and (text[left - 1].isalnum() or text[left - 1] == "_"):
        left -= 1
    right = col
    while right < len(text) and (text[right].isalnum() or text[right] == "_"):
        right += 1
    ident = text[left:right]
    return ident or None


def find_references(workspace: Path, rel: str, line: int, character: int) -> str:
    path = Path(rel) if Path(rel).is_absolute() else workspace / rel
    if not path.is_file():
        return f"Error: file not found: {rel}"
    ident = _ident_at(path, line, character)
    if not ident:
        return "No identifier at that position"
    rx = re.compile(rf"\b{re.escape(ident)}\b")
    hits: list[str] = []
    for file in _iter_code_files(workspace):
        for i, text in enumerate(file.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            if rx.search(text):
                hits.append(f"{file.relative_to(workspace).as_posix()}:{i}:{text.strip()}")
                if len(hits) >= 50:
                    return "\n".join(hits)
    return "\n".join(hits) if hits else "No references"


def goto_definition(workspace: Path, rel: str, line: int, character: int) -> str:
    path = Path(rel) if Path(rel).is_absolute() else workspace / rel
    if not path.is_file():
        return f"Error: file not found: {rel}"
    ident = _ident_at(path, line, character)
    if not ident:
        return "No identifier at that position"
    def_rx = re.compile(
        rf"\b(?:function|class|def|interface|enum|struct|record|const|let|var|type)\s+{re.escape(ident)}\b"
        rf"|\b{re.escape(ident)}\s*="
    )
    for file in _iter_code_files(workspace):
        for i, text in enumerate(file.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            if def_rx.search(text):
                return f"{file.relative_to(workspace).as_posix()}:{i}:{text.strip()}"
    refs = find_references(workspace, rel, line, character)
    first = refs.splitlines()[0] if refs and not refs.startswith("No ") else ""
    return first or "No definition"
