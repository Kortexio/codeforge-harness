/**
 * Agent and update preferences.
 * Keys marked included:false are absent from the configuration registry, so
 * vscode configuration.update throws. This file is the source of truth.
 * codeforge.ai.mode stays in workspace settings: that key is registered.
 */
export declare const AI_PREF_KEYS: readonly ["enabled", "weakModelMode", "collapseToolCards", "autoApprove", "autoApproveEdits", "autoApproveBrowser", "allowAll", "confirmRunPython", "outsideWorkspaceWrites", "previewEdits", "protectExistingTests", "shellSandbox", "fullAgentFreedom", "traceLevel", "tabCompletion", "agentCheckpointSteps", "agentHardCap", "contextBudget", "embeddingBaseUrl", "embeddingModel", "semanticIndex", "retrieveRerank", "exploreSubagent", "toolGroups", "browserHeadless", "devServerUrl", "knowledgePrefetch", "maxParallelRuns", "computerInteractive", "provider", "baseUrl", "model", "apiKey"];
export declare const UPDATE_PREF_KEYS: readonly ["checkOnStartup", "githubRepo", "apiBaseUrl", "downloadUrl", "currentVersion"];
export declare function aiPrefsFile(): string;
export declare function resetAiPrefsCache(): void;
export declare function readAiPref<T>(key: string, fallback: T): T;
export declare function readUpdatePref<T>(key: string, fallback: T): T;
export declare function writeAiPrefs(patch: Record<string, unknown>): Promise<void>;
export declare function writeUpdatePrefs(patch: Record<string, unknown>): Promise<void>;
/**
 * Copy only keys the profile settings.json actually stores.
 * A key already in the shared file is left as-is.
 */
export declare function migrateAiPrefsFromProfile(): Promise<void>;
