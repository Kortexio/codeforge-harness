# CodeForge Harness

Standalone copy of the CodeForge agent harness. The CodeForge IDE repository is not modified and is not a runtime dependency.

This package runs the same agent path as CodeForge headless and chat Agent mode: model profile, orchestrator, tools, oracle, MCP catalog, and protocol telemetry. Any Node application can call it.

Snapshot source: CodeForge `feature/long-running-agents` at `e73dd272`.

## Install

```bash
npm install
npm run build
```

Node.js 22.5 or newer is required.

## SDK

```ts
import { runAgent } from '@kortexio/codeforge-harness';

const result = await runAgent({
  workspace: '/path/to/repo',
  task: 'Fix the failing test described in the issue.',
  llm: {
    baseUrl: 'https://server.example/v1',
    apiKey: process.env.CODEFORGE_API_KEY,
    model: 'qwen4-35b-a3b',
  },
  limits: { maxSteps: 30, timeoutMs: 600_000 },
});

// result.loopExit     'done' | 'stuck' | 'budget' | 'length' | 'cancelled' | 'error'
// result.patch        git diff of the workspace after the run
// result.orchestrated true when a multi-card plan ran, same as chat/headless
// result.contractClass 'weak' | 'strong'
```

## CLI

```bash
node bin/cli.mjs run --workspace ./repo --task "Fix the bug" --base-url https://server.example/v1 --model qwen4-35b-a3b
```

## HTTP

```bash
node bin/cli.mjs serve --host 127.0.0.1 --port 8787
```

- `POST /v1/runs` body: `{ workspace, task, llm, limits }` → `{ id, status }`
- `GET /v1/runs/:id` → `{ id, status, result?, error? }`
- `GET /health` → `{ ok: true }`

A market benchmark adapter prepares the workspace, calls this API, and scores `result.patch` with the public evaluator.

## SWE-bench Verified

The adapter loads an instance from `SWE-bench/SWE-bench_Verified`, checks out `repo` at `base_commit`, runs the harness, and writes the official prediction line (`instance_id`, `model_name_or_path`, `model_patch`). The gold patch is never copied into the prediction. Harness files under `.CodeForge/` stay out of the scored diff.

```bash
python -m venv .venv
.venv\Scripts\pip install swebench
node bin/cli.mjs swebench --download
node bin/cli.mjs swebench --list
node bin/cli.mjs swebench --instance pallets__flask-5014 --eval
node bin/cli.mjs swebench --all --eval
```

`--all` walks every local Verified instance, resumes from `.cache/swebench/suite/progress.jsonl`, and writes the combined predictions to `.cache/swebench/suite/predictions.jsonl`.

`--download` writes the 500 Verified instances to `.cache/swebench/dataset/SWE-bench__SWE-bench_Verified.jsonl`. Later runs read that file first.

`--eval` calls `python -m swebench.harness.run_evaluation` and needs Docker. LLM settings come from `~/.CodeForge/ai/settings.json` unless `--base-url` and `--model` are set.

## Tests

```bash
npm test
```
