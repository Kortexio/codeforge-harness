"""Edit Jupyter .ipynb cells."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any


def _source(cell: dict[str, Any]) -> str:
    src = cell.get("source") or ""
    return "".join(src) if isinstance(src, list) else str(src)


def _set_source(cell: dict[str, Any], text: str) -> None:
    cell["source"] = text if text.endswith("\n") else text + "\n"


def edit_notebook(
    workspace: Path,
    rel: str,
    cell_index: int,
    new_source: str,
    cell_language: str | None = None,
    is_new_cell: bool = False,
) -> str:
    path = Path(rel) if Path(rel).is_absolute() else workspace / rel
    try:
        path.resolve().relative_to(workspace.resolve())
    except ValueError:
        return f"Error: path escapes workspace: {rel}"
    nb: dict[str, Any]
    try:
        nb = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        if is_new_cell:
            nb = {
                "nbformat": 4,
                "nbformat_minor": 5,
                "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}},
                "cells": [],
            }
        else:
            return f"Error: cannot read notebook: {err}"
    cells = nb.setdefault("cells", [])
    if not isinstance(cells, list):
        cells = []
        nb["cells"] = cells
    idx = max(0, int(cell_index))
    lang = (cell_language or "python").lower()
    cell_type = "markdown" if lang in {"markdown", "md"} else "code"
    if is_new_cell or idx >= len(cells):
        insert_at = min(idx, len(cells))
        cell: dict[str, Any] = {"cell_type": cell_type, "metadata": {}, "source": ""}
        if cell_type == "code":
            cell["outputs"] = []
            cell["execution_count"] = None
        _set_source(cell, new_source)
        cells.insert(insert_at, cell)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(nb, indent=1), encoding="utf-8")
        return f"Inserted {cell_type} cell at index {insert_at} in {rel}"
    cell = cells[idx]
    before = _source(cell)[:200]
    if cell_language:
        cell["cell_type"] = cell_type
        if cell_type == "code" and "outputs" not in cell:
            cell["outputs"] = []
            cell["execution_count"] = None
    _set_source(cell, new_source)
    path.write_text(json.dumps(nb, indent=1), encoding="utf-8")
    preview = before.replace("\n", " ")[:120]
    return f"Updated cell {idx} ({cell.get('cell_type')}) in {rel}\nPrevious preview: {preview}"
