/**
 * Lean first-call context — env + status one-liner + open file (OpenCode-style).
 * Full CONTEXT PACKET is assembled later when the run needs it.
 */
export interface LeanBootstrapOpts {
    workspaceRoot?: string;
    model?: string;
    sessionId?: string | null;
    statusQuestion?: boolean;
}
export interface LeanBootstrapResult {
    markdown: string;
    badge: {
        indexed: number;
        inContext: number;
    };
}
/** Short environment + handoff block for the first LLM round. */
export declare function buildLeanContextPacket(opts: LeanBootstrapOpts): Promise<LeanBootstrapResult>;
