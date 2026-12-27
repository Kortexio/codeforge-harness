/**
 * Executes the system / interaction / windows_admin tools.
 * Every mutating action reads the machine state back and fails when it does not match.
 */
export interface SystemToolContext {
    workspaceRoot?: string | null;
    signal?: AbortSignal;
}
export declare function interactiveUnavailableReason(): string | null;
/** `{ total, rows }` becomes a line per row; other objects stay JSON. */
export declare function formatSystemResult(data: unknown): string;
/**
 * Business check on what the machine reports after a mutating action.
 * Returns an error line when the change did not take effect.
 */
export declare function outcomeError(tool: string, args: Record<string, unknown>, data: unknown): string | null;
export declare function runSystemTool(name: string, args: Record<string, unknown>, ctx?: SystemToolContext): Promise<string>;
