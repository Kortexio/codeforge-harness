/**
 * Normalize Windows shell commands (cd X && rest) before sandbox execution.
 */
export declare function isPathInsideWorkspace(workspaceRoot: string, absPath: string): boolean;
export type PreparedShellCommand = {
    notRun: true;
    message: string;
} | {
    notRun?: false;
    command: string;
    cwd: string;
    display: string;
    note?: string;
};
/**
 * Prefer running under the right cwd instead of `cd path && …`.
 * Keeps && for cmd.exe chaining on Windows.
 */
/** Agent shell has no attached debugger; these flags wait until the timeout. */
export declare function inspectFlagRefusal(command: string): string | null;
export declare function prepareWindowsCommand(command: string, workspaceRoot: string): PreparedShellCommand;
