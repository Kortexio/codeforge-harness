"use strict";
/**
 * Registrable guardrail gates (P0-3).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.GateRegistry = void 0;
exports.enabledGates = enabledGates;
exports.decideGates = decideGates;
exports.getGateRegistry = getGateRegistry;
exports.setGateRegistryForTests = setGateRegistryForTests;
class GateRegistry {
    gates = new Map();
    register(gate) {
        const id = gate.id.trim();
        if (!id)
            throw new Error('GuardrailGate.id is required');
        this.gates.set(id, { ...gate, id });
        return {
            dispose: () => {
                if (this.gates.get(id)?.id === id) {
                    this.gates.delete(id);
                }
            },
        };
    }
    list() {
        return [...this.gates.values()];
    }
    get(id) {
        return this.gates.get(id);
    }
    isEnabled(id, enabledIds, fallbackDefault) {
        if (enabledIds) {
            return enabledIds.has(id);
        }
        return fallbackDefault;
    }
}
exports.GateRegistry = GateRegistry;
/** Gates the loop should run: a settings row wins; otherwise `defaultEnabled`. */
function enabledGates(gates, guardrails) {
    return gates.filter(gate => {
        const row = guardrails.find(g => g.gateId === gate.id);
        if (row)
            return row.enabled;
        return gate.defaultEnabled;
    });
}
/**
 * First `block` wins. `require-approval` reasons are merged. Missing hooks count as allow.
 * Pass `call` for beforeTool; omit it for beforeFinish.
 */
async function decideGates(gates, session, call) {
    const approvalReasons = [];
    for (const gate of gates) {
        const decision = call
            ? await gate.beforeTool?.(call, session)
            : await gate.beforeFinish?.(session);
        if (!decision || decision.action === 'allow')
            continue;
        if (decision.action === 'block')
            return decision;
        if (decision.reason.trim())
            approvalReasons.push(decision.reason.trim());
    }
    if (approvalReasons.length) {
        return { action: 'require-approval', reason: approvalReasons.join(' ') };
    }
    return { action: 'allow' };
}
let shared;
function getGateRegistry() {
    if (!shared)
        shared = new GateRegistry();
    return shared;
}
function setGateRegistryForTests(registry) {
    shared = registry;
}
//# sourceMappingURL=gateRegistry.js.map