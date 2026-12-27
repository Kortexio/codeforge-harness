/**
 * Run a literal /shell command in the workspace and return combined output.
 */
export declare function runLiteralShell(command: string, cwd: string, timeoutMs?: number): Promise<{
    code: number | null;
    output: string;
}>;
