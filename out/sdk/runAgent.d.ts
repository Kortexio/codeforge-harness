export type LoopExit = 'done' | 'stuck' | 'budget' | 'length' | 'cancelled' | 'error';
export type HarnessMode = 'agent' | 'ask' | 'explore' | 'plan';
export interface HarnessSampling {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    presence_penalty?: number;
    repeat_penalty?: number;
}
export interface HarnessLlm {
    baseUrl: string;
    model: string;
    apiKey?: string;
    provider?: string;
    serverId?: string;
    numCtx?: number;
    forceJson?: boolean;
    sampling?: HarnessSampling;
}
export interface RunAgentLimits {
    maxSteps?: number;
    hardCap?: number;
    timeoutMs?: number;
}
export interface RunAgentOptions {
    workspace: string;
    task: string;
    llm: HarnessLlm;
    limits?: RunAgentLimits;
    /** When omitted, a temp CODEFORGE_HOME is created for this run. */
    codeforgeHome?: string;
    /** Disk profiles and telemetry. Default: ~/.CodeForge, same as CodeForge headless. */
    profileHome?: string;
    weakProfile?: boolean;
    mode?: HarnessMode;
    sessionId?: string;
    history?: Array<{
        role: 'user' | 'assistant';
        content: string;
    }>;
    /** Connect MCP servers from the catalog home. Default true outside Jest. */
    connectMcp?: boolean;
    /** Host overlay applied on top of the default harness config. */
    config?: Record<string, unknown>;
    /**
     * `managed-services` keeps fullAgentFreedom as tool access only.
     * Approval and sandbox stay independent. Omitted hosts keep the current defaults.
     */
    hostPolicy?: 'managed-services';
}
export interface RunAgentResult {
    loopExit: LoopExit;
    reply: string;
    patch: string;
    elapsedMs: number;
    toolLog: string[];
    workspace: string;
    model: string;
    orchestrated: boolean;
    contractClass: 'weak' | 'strong';
    modelCallCount: number;
    tokensIn: number;
    tokensOut: number;
    /** False when any model call omitted usage. A host must not invent a cost in that case. */
    usageReported: boolean;
    protocol: Record<string, number>;
    mcpToolCount: number;
    patchError?: string;
}
export declare function runAgent(opts: RunAgentOptions): Promise<RunAgentResult>;
export declare function defaultHomeDir(): string;
