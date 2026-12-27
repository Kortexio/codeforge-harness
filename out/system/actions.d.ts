/**
 * System tool contract: action lists, argument validation, approval class, and the
 * PowerShell scripts / winget argv each action runs. Pure — no vscode, no child processes.
 */
export declare const SYSTEM_TOOLS: readonly ["process", "system_monitor", "clipboard"];
export declare const INTERACTION_TOOLS: readonly ["notify_user", "ask_user"];
export declare const WINDOWS_ADMIN_TOOLS: readonly ["registry", "service", "scheduled_task", "package", "windows_account", "run_elevated"];
export type SystemToolName = (typeof SYSTEM_TOOLS)[number] | (typeof INTERACTION_TOOLS)[number] | (typeof WINDOWS_ADMIN_TOOLS)[number];
export declare function isSystemTool(name: string): name is SystemToolName;
export declare function isWindowsAdminTool(name: string): boolean;
export declare const PROCESS_ACTIONS: readonly ["list", "kill", "set_priority"];
export declare const MONITOR_ACTIONS: readonly ["snapshot", "event_log"];
export declare const CLIPBOARD_ACTIONS: readonly ["read", "write"];
export declare const REGISTRY_ACTIONS: readonly ["read", "list", "write", "create_key", "delete_value", "delete_key"];
export declare const SERVICE_ACTIONS: readonly ["list", "status", "start", "stop", "restart", "set_startup"];
export declare const TASK_ACTIONS: readonly ["list", "get", "create", "delete", "run", "enable", "disable"];
export declare const PACKAGE_ACTIONS: readonly ["search", "list", "show", "list_upgrades", "install", "uninstall", "upgrade"];
export declare const ACCOUNT_ACTIONS: readonly ["list_users", "list_groups", "group_members", "create_user", "delete_user", "enable_user", "disable_user", "add_to_group", "remove_from_group"];
export declare const ACTIONS_BY_TOOL: Record<string, readonly string[]>;
export interface SystemApproval {
    /** Show the approval dialog before running. */
    needed: boolean;
    /** Assisted mode may skip the dialog. Allow all skips every system dialog in the agent loop. */
    autoApprovable: boolean;
    risk: 'medium' | 'high' | 'critical';
}
export declare function systemToolApproval(name: string, args: Record<string, unknown>): SystemApproval;
export declare function describeSystemCall(name: string, args: Record<string, unknown>): string;
export type Built = {
    script: string;
    timeoutMs?: number;
} | {
    error: string;
};
/** Killing these takes down the session or the OS. */
export declare const PROTECTED_PROCESS_NAMES: readonly ["system", "idle", "registry", "smss", "csrss", "wininit", "winlogon", "services", "lsass", "lsaiso", "svchost", "dwm", "fontdrvhost", "memory compression", "secure system", "sihost"];
export declare const PROCESS_PRIORITIES: readonly ["Idle", "BelowNormal", "Normal", "AboveNormal", "High"];
export declare function buildProcessScript(args: Record<string, unknown>, hostPids: number[]): Built;
export declare const EVENT_LEVELS: Record<string, number>;
export declare function buildMonitorScript(args: Record<string, unknown>): Built;
export interface RegistryPath {
    hive: string;
    subkey: string;
    display: string;
}
export declare function normalizeRegistryPath(raw: string): RegistryPath | {
    error: string;
};
export declare function registryDeleteKeyRefusal(p: RegistryPath): string | null;
export declare const REGISTRY_TYPES: readonly ["String", "ExpandString", "DWord", "QWord", "MultiString", "Binary"];
/** PowerShell expression for a registry value of the given kind. */
export declare function registryValueLiteral(type: string, value: unknown): string | {
    error: string;
};
export declare function buildRegistryScript(args: Record<string, unknown>): Built;
/** Stopping or disabling these breaks the session. */
export declare const PROTECTED_SERVICES: readonly ["rpcss", "rpceptmapper", "dcomlaunch", "lsm", "samss", "brokerinfrastructure", "power", "plugplay", "coremessagingregistrar", "systemeventsbroker", "gpsvc", "profsvc", "winmgmt", "eventlog"];
export declare const STARTUP_TYPES: readonly ["Automatic", "Manual", "Disabled"];
export declare function buildServiceScript(args: Record<string, unknown>): Built;
export declare const TASK_TRIGGERS: readonly ["once", "daily", "weekly", "logon", "startup"];
export declare function normalizeTaskFolder(raw: unknown): string | {
    error: string;
};
export declare function buildScheduledTaskScript(args: Record<string, unknown>): Built;
export declare function buildAccountScript(args: Record<string, unknown>): Built;
export interface WingetCall {
    argv: string[];
    timeoutMs: number;
    /** Package id to check with `winget list` after the call. */
    verify?: {
        id: string;
        expectInstalled: boolean;
    };
}
export declare function buildWingetCall(args: Record<string, unknown>): WingetCall | {
    error: string;
};
/** winget draws spinners and progress bars with \r and block characters. */
export declare function cleanWingetOutput(text: string): string;
export declare function wingetListHasId(output: string, id: string): boolean;
export declare const PACKAGE_MANAGERS: readonly ["winget", "choco", "msi"];
/** `name|version` lines from `choco list --limit-output`. */
export declare function chocoListHasId(output: string, id: string): boolean;
export interface PackageVerify {
    exe: string;
    argv: string[];
    timeoutMs: number;
    id: string;
    expectInstalled: boolean;
    detect: 'winget' | 'choco';
}
export interface PackageExec {
    kind: 'exec';
    exe: string;
    argv: string[];
    timeoutMs: number;
    missing: string;
    verify?: PackageVerify;
}
export type PackagePlan = {
    error: string;
} | PackageExec | {
    kind: 'script';
    script: string;
    timeoutMs?: number;
};
export declare function resolveMsiPath(raw: string, workspaceRoot?: string | null): string | {
    error: string;
};
export declare function buildPackageCall(args: Record<string, unknown>): PackagePlan;
export declare function buildElevatedFiles(command: string, cwd: string, paths: {
    inner: string;
    wrapper: string;
    out: string;
}): {
    inner: string;
    wrapper: string;
} | {
    error: string;
};
export declare function buildElevatedScript(wrapperPath: string): string;
/** Tool-result hint when Windows refused for lack of rights. */
export declare function accessDeniedHint(text: string): string;
