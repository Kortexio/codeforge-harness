"use strict";
/**
 * Registrable agent modes (P0-7) — e.g. "Zuora Workflow".
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentModeRegistry = void 0;
exports.getAgentModeRegistry = getAgentModeRegistry;
exports.setAgentModeRegistryForTests = setAgentModeRegistryForTests;
exports.toolVisibleInMode = toolVisibleInMode;
class AgentModeRegistry {
    modes = new Map();
    activeId;
    register(mode) {
        const id = mode.id.trim();
        if (!id)
            throw new Error('AgentModeDefinition.id is required');
        this.modes.set(id, { ...mode, id });
        return {
            dispose: () => {
                this.modes.delete(id);
                if (this.activeId === id)
                    this.activeId = undefined;
            },
        };
    }
    /** `null` clears the active mode. Unknown ids throw. */
    activate(id) {
        if (!id) {
            this.activeId = undefined;
            return undefined;
        }
        const mode = this.modes.get(id);
        if (!mode)
            throw new Error(`Unknown agent mode "${id}"`);
        this.activeId = id;
        return mode;
    }
    active() {
        if (!this.activeId)
            return undefined;
        return this.modes.get(this.activeId);
    }
    list() {
        return [...this.modes.values()];
    }
    get(id) {
        return this.modes.get(id);
    }
}
exports.AgentModeRegistry = AgentModeRegistry;
let shared;
function getAgentModeRegistry() {
    if (!shared)
        shared = new AgentModeRegistry();
    return shared;
}
function setAgentModeRegistryForTests(registry) {
    shared = registry;
}
/**
 * Extension tools with a namespace are hidden unless that namespace is listed.
 * Tools with no namespace stay available. `undefined` namespaces means every tool.
 */
function toolVisibleInMode(tool, mode) {
    const namespaces = mode?.toolNamespaces;
    if (!namespaces)
        return true;
    if (!tool.namespace)
        return true;
    return namespaces.includes(tool.namespace);
}
//# sourceMappingURL=agentModes.js.map