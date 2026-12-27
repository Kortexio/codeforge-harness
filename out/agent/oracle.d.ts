/**
 * Oracle: the workspace's own verification command decides when work is done.
 * The command is declared in `.CodeForge/oracle.json` — by the user, or by the agent after it
 * found how the project builds and tests. Nothing here knows a language or build tool:
 * a command is green when it exits 0.
 */
export interface OracleError {
    file: string;
    line: number;
    /** Compiler code when the output has one (e.g. CS0246, TS2304, E0425); may be empty. */
    code: string;
    msg: string;
}
export interface OracleResult {
    ok: boolean;
    /** Commands actually run (stops at the first failing one). */
    commands: string[];
    errors: OracleError[];
    failedTests: string[];
    /** Last command output (already clipped by the shell bridge). */
    output: string;
    durationMs: number;
}
export interface OracleConfig {
    /** Run in order from the workspace root; empty when `none` is set. */
    commands: string[];
    /** Recorded reason this workspace has no automated verification. */
    none?: string;
}
export declare const ORACLE_FILE = ".CodeForge/oracle.json";
export interface OracleFs {
    exists(p: string): boolean;
    readText(p: string): string | undefined;
    /** Entry names of a directory ([] when missing). */
    list(p: string): string[];
    isDir(p: string): boolean;
}
export declare const nodeOracleFs: OracleFs;
/** The declared verification for a workspace (`.CodeForge/oracle.json`), or undefined. */
export declare function detectOracle(root: string | undefined, fsx: OracleFs): OracleConfig | undefined;
/** `{ commands: [...] }`, `{ command: "..." }` or `{ none: "reason" }`. */
export declare function parseOracleConfig(raw: unknown): OracleConfig | undefined;
export declare function serializeOracleConfig(cfg: OracleConfig): string;
/** The shell could not find the program (cmd.exe 9009, POSIX 127, PowerShell). */
export declare function commandNotFound(shellOutput: string): boolean;
/**
 * Compiler-style errors, deduplicated. Two layouts cover most toolchains:
 * `file(line[,col]): error CODE: msg` and `file:line[:col]: error[CODE]: msg`.
 */
export declare function parseCompilerErrors(output: string): OracleError[];
/** Failed test names from common runner layouts (TAP, xUnit/NUnit, jest/vitest, pytest, go test). */
export declare function parseFailedTests(output: string): string[];
export declare function exitCodeOf(shellOutput: string): number;
/** Run the configured commands in order, stopping at the first failure. */
export declare function runOracle(cfg: OracleConfig, run: (command: string) => Promise<string>): Promise<OracleResult>;
/** Oracle result as the model sees it: status, parsed errors and failed tests, then the output. */
export declare function formatOracleResult(r: OracleResult, reason: string): string;
