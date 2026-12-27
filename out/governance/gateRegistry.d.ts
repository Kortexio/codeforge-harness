/**
 * Registrable guardrail gates (P0-3).
 */
import type { ToolRisk } from '../agent/toolRegistry';
export interface GateSession {
    workspaceRoot?: string | null;
    sessionId?: string;
    task?: string;
    /** Mutable notes gates may set for later gates / UI. */
    notes: string[];
}
export type GateDecision = {
    action: 'allow';
} | {
    action: 'block';
    reason: string;
} | {
    action: 'require-approval';
    reason: string;
};
export interface GuardrailGate {
    id: string;
    title: string;
    description: string;
    defaultEnabled: boolean;
    params?: Record<string, number | boolean | string>;
    beforeTool?(call: {
        name: string;
        args: unknown;
        risk: ToolRisk;
    }, s: GateSession): GateDecision | Promise<GateDecision>;
    beforeFinish?(s: GateSession): GateDecision | Promise<GateDecision>;
}
export interface Disposable {
    dispose(): void;
}
export declare class GateRegistry {
    private readonly gates;
    register(gate: GuardrailGate): Disposable;
    list(): GuardrailGate[];
    get(id: string): GuardrailGate | undefined;
    isEnabled(id: string, enabledIds: Set<string> | undefined, fallbackDefault: boolean): boolean;
}
export interface GuardrailToggle {
    gateId: string;
    enabled: boolean;
}
/** Gates the loop should run: a settings row wins; otherwise `defaultEnabled`. */
export declare function enabledGates(gates: GuardrailGate[], guardrails: GuardrailToggle[]): GuardrailGate[];
/**
 * First `block` wins. `require-approval` reasons are merged. Missing hooks count as allow.
 * Pass `call` for beforeTool; omit it for beforeFinish.
 */
export declare function decideGates(gates: GuardrailGate[], session: GateSession, call?: {
    name: string;
    args: unknown;
    risk: ToolRisk;
}): Promise<GateDecision>;
export declare function getGateRegistry(): GateRegistry;
export declare function setGateRegistryForTests(registry: GateRegistry | undefined): void;
