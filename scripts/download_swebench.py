"""Download a SWE-bench split to a local JSONL file."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from datasets import load_dataset


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: download_swebench.py <dataset> <out.jsonl>", file=sys.stderr)
        return 2
    dataset_name, out_path = sys.argv[1], Path(sys.argv[2])
    split = load_dataset(dataset_name, split="test")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(out_path.suffix + ".tmp")
    count = 0
    with tmp_path.open("w", encoding="utf-8", newline="\n") as fh:
        for row in split:
            fh.write(json.dumps(dict(row), default=str, ensure_ascii=False) + "\n")
            count += 1
    tmp_path.replace(out_path)
    print(json.dumps({"dataset": dataset_name, "path": str(out_path), "instances": count}))
    return 0 if count else 1


if __name__ == "__main__":
    raise SystemExit(main())
