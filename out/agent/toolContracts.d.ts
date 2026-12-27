/**
 * Tool + system contracts sent to the model (English).
 * Behavior comes from these schemas/prompts — not from chat-phrase crutches.
 */
import type { ContractClass } from './modelProfile';
export type ToolContractPromptKnobs = {
    renameSearchRule?: boolean;
    shellCmdExeHints?: boolean;
    /** Effective I/O class for this run. Default weak. */
    contractClass?: ContractClass;
};
/** @deprecated Prefer buildToolSystemContract(activeNames). Kept for callers that need the full text. */
export declare const TOOL_SYSTEM_CONTRACT: string;
/**
 * System tool contract mentioning only tools that are active this run.
 * Pass undefined/empty to include every optional section (legacy full surface).
 */
export declare function buildToolSystemContract(activeNames?: Iterable<string>, prompt?: ToolContractPromptKnobs): string;
/** Per-tool OpenAI function descriptions (and key parameter notes). Weak-tier defaults. */
export declare const TOOL_DESCRIPTIONS: {
    readonly read: "Read a whole file (numbered lines). Omit startLine and limit: the file comes back in one call when it is at most 100000 characters. A larger file returns its size and no body — then call retrieve or search, or pass startLine and limit (≥80 lines) for one range. A 1-line or paging walk is ignored. Do not emit more than one read for the same path in one step. Do not read a path again after it was returned in full. Use before edit so old_string matches disk.";
    readonly write: "Create a new file or replace an entire file body. Prefer a short body: for large new files write a minimal skeleton (<60 lines) then grow with edit. For small changes to an existing file use edit instead. After a short diagnosis, call write/edit to apply — do not stop at a bug list. Requires path and full content.";
    readonly edit: string;
    readonly apply_patch: "Apply a *** Begin Patch *** … *** End Patch *** block (when exposed). Prefer for multi-hunk or multi-file updates; keep patches focused. Requires patch (or patchText); optional path if the body omits Update File.";
    readonly dotnet: ".NET CLI structured actions: new | sln_add | add_reference | add_package | build | test. Prefer this over raw shell for dotnet commands, and prefer new / sln_add / add_reference / add_package over hand-writing .csproj/.sln bodies. Requires action; other fields depend on action.";
    readonly set_verify_command: string;
    readonly list: "List one directory (non-recursive by default). path required. Set recursive true only for shallow trees; prefer a subfolder over the workspace root.";
    readonly search: "Regex/text search across workspace files. pattern required; optional path to scope. Follow-up after retrieve, for a symbol, import, or error string already in a tool result. At most a few searches per path per turn. Do not grow a pattern with extra | terms, and do not serial-grep a file that was already read.";
    readonly search_history: "Search earlier chats in this workspace. query required; optional limit. Returns the session, title, date, a snippet, and the transcript file. Use search on that file for a keyword before reading a small window. Do not read the whole transcript.";
    readonly retrieve: "Semantic/lexical top-k code snippets for a natural-language query. Prefer for “where is X?” and for locating code from a tool-error symptom before search/list. query required; optional k (default 6).";
    readonly delete: "Delete a file at path. Irreversible in the workspace — use only when the task requires removal.";
    readonly rename: "Rename or move a file (oldPath → newPath). Both paths required. Files only — to rename a symbol, edit each occurrence, then search the old name until no hits remain.";
    readonly open: "Reveal/open a file in the editor UI. Does not modify contents. path required.";
    readonly shell: string;
    readonly shellUnixHints: "cmd.exe has no Unix tools or heredocs: use del (not rm), type (not cat), findstr (not grep/tail/head), %TEMP% (not /tmp); create files with write, not `cat > file << EOF`; PowerShell cmdlets (Set-Content, Out-File) do not run here.";
    readonly await_shell: "Wait/poll a background shell job. id required (from shell background). Optional pattern regex on output; optional block_until_ms.";
    readonly web_search: "Search the public web (no API key) when the repo and the context packet do not support the fact. query required; optional max_results.";
    readonly web_fetch: "Fetch an http(s) URL and return readable text. url required; optional max_chars. Localhost is allowed. file: and link-local metadata hosts are blocked.";
    readonly todo_write: "Create or update a multi-step checklist for this session. todos array required (content; optional id/status). merge defaults true.";
    readonly submit_and_exit: "Declare the Agent turn finished. summary required; verified true only when tool output shows the requirement is met (oracle green or recorded none, and the last local After-state has no console/page errors). Without this tool, an Agent turn with open work is not done.";
    readonly git_add: "Stage files (git add). Optional paths array; omit to stage all relevant changes.";
    readonly git_commit: "Create a git commit. message required. Prefer after git_add when staging is needed.";
    readonly git_push: "Push the current branch (git push). Optional set_upstream, remote, branch.";
    readonly gh_pr_create: "Create a GitHub pull request via gh. title and body required; optional base, draft.";
    readonly edit_notebook: "Edit or insert a Jupyter .ipynb cell. path, cell_index, new_source required; optional cell_language, is_new_cell.";
    readonly generate_image: "Generate an image from a prompt (local SVG or images API). Saves under .CodeForge/artifacts/images/. prompt required; optional filename.";
    readonly canvas_write: "Write a canvas doc under .CodeForge/canvas/ (md or html) and open it beside the chat. Same id reopens and replaces that artifact. id, title, and content required; optional format (md|html).";
    readonly voice_status: "Report whether voice input is available (status only; does not record audio).";
    readonly diagnostics: "Language-server errors and warnings for a file or the workspace. Optional path. Use this as proof of compile/type health alongside the oracle, not a phrase in the final summary.";
    readonly symbols: "List document symbols (path) or search workspace symbols (query). Provide path and/or query.";
    readonly references: "Find references at a 1-based line (and character) in a file. path and line required.";
    readonly definition: "Go to definition at a 1-based line (and character) in a file. path and line required.";
    readonly git_status: "Show working-tree status (git status). No arguments.";
    readonly git_diff: "Show git diff. Optional path to scope to one file.";
    readonly git_log: "Show recent commits. Optional limit.";
    readonly git_commit_msg: "Suggest a commit message from current changes. No required args.";
    readonly git_blame: "Git blame for a file. path required; optional start/end line.";
    readonly git_conflicts: "List merge conflict paths in the workspace. No arguments.";
    readonly wiki_read: "Read a project wiki doc by id, or list ids if omitted.";
    readonly wiki_write: "Create/update a project wiki document. id and content (or fields) as required by the schema.";
    readonly wiki_search: "Search project wiki documents. query required.";
    readonly wiki_fact: "Add or supersede a project fact (key/value). key and value required; optional reason.";
    readonly wiki_facts: "List current project facts. No arguments.";
    readonly update_status: "Save a handoff checkpoint before wrapping up: objective, stoppedAt, next (required); optional blockers, files.";
    readonly think: "Record a short reasoning step before a non-obvious next action. thought required. No side effects — does not read or change files.";
    readonly browser_navigate: string;
    readonly browser_snapshot: string;
    readonly browser_click: string;
    readonly browser_type: string;
    readonly browser_hover: "Hover a CSS selector or @ref. selector required.";
    readonly browser_key: string;
    readonly browser_mouse: string;
    readonly browser_tabs: "Playwright tabs owned by CodeForge. action: list | new | switch | close. switch and close need id.";
    readonly computer_screenshot: "Capture the Windows virtual screen (all monitors) to an artifact. Needs the turn grant. Not written to the wiki.";
    readonly computer_click: "Click virtual-screen x,y on Windows. Optional button (left | right | middle, default left) and double (true for a double-click). Needs the turn grant. Refused while an approval dialog is open.";
    readonly computer_move: "Move the pointer to virtual-screen x,y. Needs the turn grant.";
    readonly computer_type: "Type text into the focused OS window via SendKeys. text required. Needs the turn grant.";
    readonly computer_key: "Press a SendKeys token: {ENTER}, {TAB}, ^c (Ctrl+C), %{F4} (Alt+F4), +{TAB} (Shift+Tab). key required. For the Windows key use computer_hotkey. Needs the turn grant.";
    readonly computer_scroll: "Scroll the mouse wheel. dy is notches (positive up). Needs the turn grant.";
    readonly computer_drag: "Press at x1,y1, move to x2,y2 and release (drag-and-drop, selections, sliders). Optional button (default left). Virtual-screen pixels. Needs the turn grant.";
    readonly computer_hotkey: "Press a key chord such as ctrl+shift+esc, win+r, alt+tab, ctrl+s. keys required (names: ctrl, shift, alt, win, enter, esc, tab, space, f1-f24, arrows, letters, digits). Needs the turn grant.";
    readonly computer_ocr: "Read text on screen with Windows OCR. Optional region x,y,width,height (default: all monitors). Optional find: returns only lines containing that text with a cx,cy click point. Coordinates are virtual-screen pixels for computer_click. Needs the turn grant.";
    readonly computer_find_image: "Find a template image on the Windows virtual screen (pixel match). path is a PNG/BMP/JPG of the element. Optional region x,y,width,height and min_score (0-1, default 0.9). Returns the box and a cx,cy click point, or \"No match\" when the best score is below min_score. Needs the turn grant.";
    readonly web_download: "Download an http(s) URL to a workspace file. url and path (workspace-relative) required; optional max_mb (default 200) and overwrite. Returns bytes and sha256 of the saved file.";
    readonly process: string;
    readonly system_monitor: string;
    readonly clipboard: "Read or replace the clipboard text. action: read | write (text required for write). Each call asks the user, since the clipboard can hold secrets.";
    readonly notify_user: "Notify the user without waiting for a reply: a CodeForge notification, plus a Windows tray balloon when the IDE is not focused (tray true/false overrides). message required; optional title, level (info | warning | error).";
    readonly ask_user: "Ask the user a question and wait for the answer (quick pick / input box). question required; optional options (string list), multiple (pick several), allow_free_text (default true). Returns the answer, or that the user dismissed it.";
    readonly registry: string;
    readonly service: string;
    readonly scheduled_task: string;
    readonly package: string;
    readonly windows_account: string;
    readonly run_elevated: string;
    readonly browser_screenshot: string;
    readonly delegate_task: string;
    readonly create_goal: "Persist the session goal until it is done. text required.";
    readonly update_goal: "Update the session goal. action: done | replace. text required when action is replace.";
    readonly rename_chat: "Rename the current chat session. title required.";
    readonly mcp_call: "Call an MCP tool by its full name server__tool. tool is required. arguments is optional. A bare tool name is rejected when two connected servers expose it. Do not read mcp.json and do not spawn node or npx to reach an MCP server.";
    readonly skill: "Load a playbook/skill by id or title when you need domain conventions or a workflow. name required. Catalog is injected at runtime.";
};
export type ToolDescriptionName = Exclude<keyof typeof TOOL_DESCRIPTIONS, 'shellUnixHints'>;
export declare function toolDescription(name: ToolDescriptionName, prompt?: ToolContractPromptKnobs): string;
