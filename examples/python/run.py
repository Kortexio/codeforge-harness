"""Run the Python harness against a workspace."""

from __future__ import annotations

import json
import os
import sys

from codeforge_harness import run_agent


def main() -> int:
    if len(sys.argv) < 2:
        print("usage: python examples/python/run.py <workspace> [task]", file=sys.stderr)
        return 2
    workspace = sys.argv[1]
    task = sys.argv[2] if len(sys.argv) > 2 else "Fix the failing test described in the issue."
    result = run_agent(
        workspace=workspace,
        task=task,
        llm={
            "baseUrl": os.environ.get("CODEFORGE_BASE_URL", "http://127.0.0.1:11434/v1"),
            "apiKey": os.environ.get("CODEFORGE_API_KEY", ""),
            "model": os.environ.get("CODEFORGE_MODEL", "qwen4-35b-a3b"),
        },
    )
    print(json.dumps({"loopExit": result.get("loopExit"), "patch": result.get("patch")}, indent=2))
    return 0 if result.get("loopExit") == "done" else 1


if __name__ == "__main__":
    raise SystemExit(main())
