"use strict";
/**
 * Extension context providers for the context engine (P0-8).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContextProviderRegistry = void 0;
exports.getContextProviderRegistry = getContextProviderRegistry;
class ContextProviderRegistry {
    providers = new Map();
    register(provider) {
        const id = provider.id.trim();
        if (!id)
            throw new Error('ContextProvider.id is required');
        this.providers.set(id, provider);
        return {
            dispose: () => {
                this.providers.delete(id);
            },
        };
    }
    list() {
        return [...this.providers.values()].sort((a, b) => b.priority - a.priority);
    }
    async collect(req) {
        const chunks = [];
        for (const p of this.list()) {
            try {
                const part = await p.provide(req);
                chunks.push(...part);
            }
            catch {
                /* skip failing providers */
            }
        }
        return chunks;
    }
}
exports.ContextProviderRegistry = ContextProviderRegistry;
let shared;
function getContextProviderRegistry() {
    if (!shared)
        shared = new ContextProviderRegistry();
    return shared;
}
//# sourceMappingURL=providers.js.map