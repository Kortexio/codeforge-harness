/**
 * Windows PowerShell 5.1 runner shared by computer use and system tools.
 * Scripts go through a temp .ps1 file so quoting never depends on the command line.
 */
export interface PowerShellResult {
    stdout: string;
    stderr: string;
    exitCode: number;
    timedOut: boolean;
}
export interface PowerShellOptions {
    timeoutMs?: number;
    signal?: AbortSignal;
}
/** Single-quoted PowerShell literal. Safe for any string value. */
export declare function psQuote(value: string): string;
/** `@('a','b')` array literal. */
export declare function psArray(values: readonly string[]): string;
export declare function windowsOnlyReason(feature: string): string | null;
export declare function runPowerShellScript(script: string, opts?: PowerShellOptions): Promise<PowerShellResult>;
/** Strips the CLIXML/progress noise PowerShell writes to stderr. */
export declare function cleanPowerShellError(stderr: string): string;
/** Runs a script and returns stdout, or an `Error: …` line with the PowerShell message. */
export declare function runPowerShellText(script: string, opts?: PowerShellOptions): Promise<string>;
