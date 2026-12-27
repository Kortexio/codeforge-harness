"use strict";
/**
 * Extensible agent tool registry (P0-1).
 * Native tools register at startup; extensions add tools via CodeForgeApi.tools.register.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToolRegistry = void 0;
exports.approvalLevelForRisk = approvalLevelForRisk;
exports.riskRequiresApproval = riskRequiresApproval;
exports.toolNeedsApproval = toolNeedsApproval;
exports.getToolRegistry = getToolRegistry;
exports.setToolRegistryForTests = setToolRegistryForTests;
/** HITL approval risk level derived from ToolRisk. */
function approvalLevelForRisk(risk) {
    switch (risk) {
        case 'read':
            return 'low';
        case 'local-write':
            return 'medium';
        case 'shell':
        case 'remote-write':
            return 'high';
        case 'remote-prod-write':
            return 'critical';
        default:
            return 'medium';
    }
}
/** Whether this risk class needs user approval (before auto-approve policy). */
function riskRequiresApproval(risk) {
    return risk !== 'read';
}
/** Whether this tool needs user approval (before auto-approve policy). */
function toolNeedsApproval(def) {
    if (typeof def.requiresApproval === 'boolean') {
        return def.requiresApproval;
    }
    return riskRequiresApproval(def.risk);
}
class ToolRegistry {
    tools = new Map();
    changeListeners = new Set();
    onDidChange(listener) {
        this.changeListeners.add(listener);
        return {
            dispose: () => {
                this.changeListeners.delete(listener);
            },
        };
    }
    emitChange() {
        for (const l of this.changeListeners) {
            try {
                l();
            }
            catch {
                /* ignore listener errors */
            }
        }
    }
    register(def) {
        const name = def.name.trim();
        if (!name) {
            throw new Error('ToolDefinition.name is required');
        }
        this.tools.set(name, { ...def, name });
        this.emitChange();
        return {
            dispose: () => {
                const cur = this.tools.get(name);
                if (cur === def || cur?.name === name) {
                    this.tools.delete(name);
                    this.emitChange();
                }
            },
        };
    }
    get(name) {
        return this.tools.get(name);
    }
    list(filter) {
        let list = [...this.tools.values()];
        if (filter?.namespace !== undefined) {
            list = list.filter(t => t.namespace === filter.namespace);
        }
        return list;
    }
    toOpenAiTools(filter) {
        return this.list(filter).map(t => ({
            type: 'function',
            function: {
                name: t.name,
                description: t.description,
                parameters: t.parameters,
            },
        }));
    }
    async execute(name, args, ctx) {
        const def = this.tools.get(name);
        if (!def) {
            return { content: `Error: unknown tool "${name}"`, isError: true };
        }
        if (def.isEnabled && !def.isEnabled(ctx)) {
            return { content: `Error: tool "${name}" is disabled in this context`, isError: true };
        }
        try {
            return await def.execute(args, ctx);
        }
        catch (err) {
            return {
                content: `Error: ${err instanceof Error ? err.message : String(err)}`,
                isError: true,
            };
        }
    }
}
exports.ToolRegistry = ToolRegistry;
let shared;
function getToolRegistry() {
    if (!shared) {
        shared = new ToolRegistry();
    }
    return shared;
}
/** Test helper — replace the shared registry. */
function setToolRegistryForTests(registry) {
    shared = registry;
}
//# sourceMappingURL=toolRegistry.js.map