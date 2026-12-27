/**
 * Canonical CodeForge on-disk layout.
 *
 * ~/.CodeForge/
 *   ai/state.db        # sessions, messages, checkpoints, FTS, plan links, AI line hashes
 *   ai/sessions/{id}/  # legacy session.json, imported into state.db (not renamed)
 *   ai/mcps/<server>/  # tool name, description, inputSchema (never env or headers)
 *   ai/memory/{wsHash}/
 *   ai/artifacts/
 *   ai/traces/
 *   ai/policies/
 *   ai/settings.json   # shared servers/models/MCP (install + vscode:dev)
 *   ai/prefs.json      # shared agent and update preferences
 *   projects/{wsHash}/transcripts/
 *   projects/{wsHash}/terminals/
 *   skills/
 *   rules/
 *   agents/
 *   automations/
 *   cli-config.json
 *   hooks.json + hooks/
 *   code-index/{wsHash}/
 *   model-cache/
 * {workspace}/.CodeForge/
 *   memory/records/    # gitignored checkpoints; plan.md points at the current plan
 *   plans/<id>.plan.md # user-editable plan; plans/.gitignore ignores the tree
 *   tool-output/
 *   canvas/
 *   skills/ rules/ agents/ hooks.json
 */
export declare function homeRoot(): string;
export declare function workspaceRoot(workspaceFolder?: string): string | undefined;
export declare function workspaceHash(workspaceFolder: string): string;
export declare function sessionsDir(): string;
export declare function sessionDir(sessionId: string): string;
export declare function artifactsDir(): string;
export declare function tracesDir(): string;
export declare function policiesDir(): string;
export declare function skillsDir(): string;
export declare function rulesDir(): string;
export declare function hooksDir(): string;
export declare function agentsDir(): string;
export declare function automationsDir(): string;
export declare function cliConfigFile(): string;
export declare function canvasDir(workspaceFolder: string): string;
/** Shared AI servers/models/MCP across install + vscode:dev profiles. */
export declare function aiSettingsFile(): string;
/**
 * Root for per-model profiles and protocol rollups.
 * Independent of CODEFORGE_HOME (bench uses a temp home). Override with
 * CODEFORGE_MODEL_PROFILE_HOME for tests.
 */
export declare function modelProfileHome(): string;
export declare function modelProfilesRoot(): string;
/** Safe directory segment for a model or server id. */
export declare function modelSafeName(raw: string): string;
export declare function modelProfileDir(serverId: string, model: string): string;
export declare function codeIndexDir(workspaceFolder: string): string;
export declare function modelCacheDir(): string;
/** Project memory lives in the workspace when available; falls back to ~/.CodeForge/ai/memory/{hash}. */
export declare function projectMemoryDir(workspaceFolder?: string): string;
export declare function sessionWikiDir(sessionId: string): string;
export declare function ensureDir(dir: string): Promise<string>;
/** Create the top-level home layout (idempotent). */
export declare function ensureHomeLayout(): Promise<void>;
