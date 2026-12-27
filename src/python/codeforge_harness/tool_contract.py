"""Node-equivalent tool contract text for the system prompt."""

from __future__ import annotations

from typing import Iterable


def build_tool_system_contract(active_names: Iterable[str] | None, *, weak: bool = True) -> str:
    active = set(active_names) if active_names is not None else None

    def has(*names: str) -> bool:
        return active is None or any(name in active for name in names)

    strong = not weak
    lines = [
        "### Tool contract",
        "Call tools to inspect and change the workspace. Chat text alone never updates files.",
    ]
    mutations: list[str] = []
    if has("edit"):
        mutations.append("edit (block/function spans)" if strong else "edit (surgical)")
    if has("write"):
        mutations.append("write (create/full replace)")
    if has("apply_patch"):
        mutations.append("apply_patch (when exposed)")
    if mutations:
        lines.append(f"Mutations: {', '.join(mutations)}.")
    if has("edit") or has("apply_patch"):
        lines.append(
            "Before edit/apply_patch: read the target this turn; copy a unique contiguous span (prefer a whole function or block) without line-number prefixes. Prefer apply_patch when exposed for multi-hunk or multi-file changes."
            if strong
            else 'Before edit/apply_patch: read the target span this turn; copy old_string from that result (omit "  N|" prefixes). Never invent old_string from memory.'
        )
    if has("edit") or has("write") or has("apply_patch"):
        lines.append(
            "If a mutate tool reports already applied / identical / nothing to change — stop retrying that change and continue elsewhere or summarize."
        )
    if (has("edit") and has("write")) or has("apply_patch"):
        lines.append(
            "When a step needs several independent changes (new files, or non-overlapping spans), issue all those edit/write/apply_patch calls in the same response. Prefer one apply_patch with multiple hunks when that tool is exposed."
            if strong
            else "When a step needs several independent changes (new files, or edits to different spans of one file), issue all those edit/write calls in the same response. They run in the order given and each reports its own result; do not wait for a reply between them."
        )
    explore: list[str] = []
    if has("retrieve"):
        explore.append("retrieve")
    if has("diagnostics"):
        explore.append("diagnostics")
    if has("symbols") or has("definition") or has("references"):
        explore.append("symbols/definition/references")
    if has("read"):
        explore.append("read")
    if has("search"):
        explore.append("search")
    if has("list"):
        explore.append("list")
    if explore:
        lines.append(f"Exploration: {', '.join(explore)}.")
    if has("retrieve") and has("read"):
        lines.append(
            "Locate code with retrieve (or a known symbol), then read each path once. A file that fits comes back whole; do not page it. Batch independent reads of different paths in one step. Use search only with a concrete pattern already present in a tool result."
            if strong
            else "Locate code with one retrieve on the symptom (or a known symbol), then read that path once, then mutate. Use search only with a concrete pattern already present in a tool result; do not walk the repo with serial greps."
        )
        lines.append("Issue independent retrieve/read calls together when useful.")
    commands: list[str] = []
    if has("shell"):
        commands.append("shell (cmd.exe)")
    if has("dotnet"):
        commands.append("dotnet")
    if has("web_search") or has("web_fetch"):
        commands.append("web_search/web_fetch for docs the repo does not contain")
    if has("await_shell"):
        commands.append("await_shell for background jobs")
    if commands:
        lines.append(f"Commands: {'; '.join(commands)}.")
    if has("browser_navigate", "browser_snapshot", "browser_click", "browser_type"):
        lines.append(
            "Browser: Playwright bundled with CodeForge (one Chromium for any workspace). browser_key sends Enter, Space, WASD and arrows. browser_mouse clicks viewport pixels. Use those for a canvas or WebGL game; browser_click and browser_type only hit HTML. Canvas pixels are in browser_screenshot, not in the text snapshot. Do not tell the user to open the URL. Do not add Playwright to the workspace. mcp_call is not the page driver. Use computer_* only for the OS desktop."
        )
    if has("computer_click", "computer_screenshot"):
        lines.append(
            "Computer: virtual-screen pixels across monitors. It bypasses the shell sandbox and needs a grant for this turn. Screenshot and OCR are allowed during an approval dialog; input is not."
        )
    if has("computer_ocr"):
        lines.append(
            "To act on visible text, call computer_ocr with find, then click the returned cx,cy. Do not guess pixel positions from memory."
        )
    if has("computer_find_image"):
        lines.append(
            "To click a picture rather than text, call computer_find_image with a template image, then computer_click at the returned cx,cy. A score below the minimum is no match — do not click a guess."
        )
    if has("process", "system_monitor", "registry", "service", "scheduled_task", "package", "windows_account"):
        lines.append(
            'Windows: prefer process / system_monitor / registry / service / scheduled_task / package / windows_account over shell equivalents (tasklist, reg, sc, schtasks, winget, net user). Read actions run directly; changes show an approval dialog and report the state read back afterwards. An "Error:" result means the change did not take effect.'
        )
    if has("run_elevated"):
        lines.append(
            "Access denied means the action needs Administrator: use run_elevated (the user confirms at the UAC prompt) — do not retry the same call."
        )
    if has("ask_user"):
        lines.append(
            "When a decision belongs to the user (destructive choice, ambiguous target, missing credential), call ask_user with options instead of guessing. A dismissed question is not consent."
        )
    lines.append("Prefer dedicated tools over shell for file and git operations.")
    if has("think"):
        lines.append("Call `think` before a non-obvious next action; it has no side effects.")
    if has("update_status"):
        lines.append("Prefer update_status before a final wrap-up.")
    if has("submit_and_exit"):
        lines.append(
            "When open work is finished and verified, call submit_and_exit (summary + verified). Prose alone does not end an Agent turn with writes, open plan items, or open checklist rows."
        )
    effectful: list[str] = []
    if has("edit"):
        effectful.append("edit")
    if has("write"):
        effectful.append("write")
    if has("shell"):
        effectful.append("shell")
    if has("browser_click", "browser_type", "browser_navigate"):
        effectful.append("browser act")
    effect_phrase = "/".join(effectful) if effectful else "an effectful tool"
    lines.append(
        f"Implementation finish: exploration-only (read/search/list/…) is not done. After a short look, call {effect_phrase} or reply `blocked: <reason>`. A bug list or plan is not a substitute for applying the change."
    )
    lines.append(
        "Runnable UI/apps: build/test green is not done — call browser_navigate and browser_screenshot before the final summary. CodeForge bundles Playwright for every workspace. A canvas, WebGL or 2D canvas frame is in that screenshot; the text snapshot only names the canvas and will look unchanged. Do not ask the user to open the URL. Do not reply blocked because the snapshot has no game pixels. Do not add Playwright to the workspace."
        if has("browser_navigate")
        else "Runnable UI/apps: build/test green is not done — launch the app (shell start/dev) and observe the process output before the final summary. Opening a window that still fails at runtime is not done."
    )
    if has("search") and (has("edit") or has("write") or has("apply_patch")):
        lines.append(
            "Renaming or removing an identifier is done only when a search for the old name in the requested scope returns no hits — definitions, imports, call sites and object/export keys (`oldName: x.newName` still exposes oldName). Passing tests do not prove a rename. Keep the old name only if the task asks for an alias."
        )
    lines.append(
        "Final reply: short summary of what tools changed (or that nothing was needed) — not an unapplied patch pasted as the answer."
    )
    return "\n".join(lines)
