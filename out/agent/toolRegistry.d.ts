/**
 * Extensible agent tool registry (P0-1).
 * Native tools register at startup; extensions add tools via CodeForgeApi.tools.register.
 */
export type ToolRisk = 'read' | 'local-write' | 'remote-write' | 'remote-prod-write' | 'shell';
/** Minimal JSON Schema subset used for OpenAI function parameters. */
export type JSONSchema7 = Record<string, unknown>;
export interface ApprovalRequest {
    tool: string;
    arguments: Record<string, unknown>;
    risk: 'low' | 'medium' | 'high' | 'critical';
    reason: string;
}
export interface ToolTrace {
    record(partial: {
        type: string;
        label: string;
        detail?: string;
        durationMs?: number;
    }): void;
    tool?(opts: {
        name: string;
        durationMs: number;
        success: boolean;
        detail?: string;
    }): void;
}
export interface ToolContext {
    workspaceRoot?: string | null;
    sessionId?: string;
    signal: AbortSignal;
    trace: ToolTrace;
    approve(req: ApprovalRequest): Promise<boolean>;
    progress(msg: string): void;
    /** Host extras for native builtins (agent loop opts, call id, depth, …). */
    extras?: Record<string, unknown>;
}
export interface ToolDefinition<A = unknown> {
    name: string;
    description: string;
    parameters: JSONSchema7;
    risk: ToolRisk;
    namespace?: string;
    /** Override HITL gate; default = risk !== 'read'. */
    requiresApproval?: boolean;
    isEnabled?(ctx: ToolContext): boolean;
    execute(args: A, ctx: ToolContext): Promise<ToolResult>;
}
export interface ToolResult {
    content: string;
    artifactRef?: string;
    data?: unknown;
    isError?: boolean;
}
export interface OpenAiTool {
    type: 'function';
    function: {
        name: string;
        description: string;
        parameters: JSONSchema7;
    };
}
export interface Disposable {
    dispose(): void;
}
export type ToolListFilter = {
    namespace?: string;
};
/** HITL approval risk level derived from ToolRisk. */
export declare function approvalLevelForRisk(risk: ToolRisk): ApprovalRequest['risk'];
/** Whether this risk class needs user approval (before auto-approve policy). */
export declare function riskRequiresApproval(risk: ToolRisk): boolean;
/** Whether this tool needs user approval (before auto-approve policy). */
export declare function toolNeedsApproval(def: Pick<ToolDefinition, 'risk' | 'requiresApproval'>): boolean;
export declare class ToolRegistry {
    private readonly tools;
    private readonly changeListeners;
    onDidChange(listener: () => void): Disposable;
    private emitChange;
    register(def: ToolDefinition): Disposable;
    get(name: string): ToolDefinition | undefined;
    list(filter?: ToolListFilter): ToolDefinition[];
    toOpenAiTools(filter?: ToolListFilter): OpenAiTool[];
    execute(name: string, args: unknown, ctx: ToolContext): Promise<ToolResult>;
}
export declare function getToolRegistry(): ToolRegistry;
/** Test helper — replace the shared registry. */
export declare function setToolRegistryForTests(registry: ToolRegistry | undefined): void;
