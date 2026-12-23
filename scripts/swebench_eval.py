"""Run the official SWE-bench evaluator.

On Windows, pathlib writes text files with CRLF. The evaluator copies eval.sh
into a Linux container, and bash then fails on the trailing CR. Force LF for
shell scripts and patches so the official harness can score the prediction.
"""

from __future__ import annotations

import runpy
import sys
from pathlib import Path

_orig_write_text = Path.write_text


def _write_text(self: Path, data: str, encoding: str | None = None, errors: str | None = None, newline: str | None = None):
    name = self.name.lower()
    if newline is None and (name.endswith(".sh") or name.endswith(".diff") or name.endswith(".patch")):
        newline = "\n"
        if isinstance(data, str):
            data = data.replace("\r\n", "\n")
    return _orig_write_text(self, data, encoding=encoding, errors=errors, newline=newline)


Path.write_text = _write_text  # type: ignore[method-assign]


if __name__ == "__main__":
    sys.argv = ["swebench.harness.run_evaluation", *sys.argv[1:]]
    runpy.run_module("swebench.harness.run_evaluation", run_name="__main__")
