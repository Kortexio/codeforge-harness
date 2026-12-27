"use strict";
/**
 * Memory scopes + provider interface (P0-6).
 * Native project/session wiki remains the default provider.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MemoryScopeRegistry = void 0;
exports.getMemoryScopeRegistry = getMemoryScopeRegistry;
exports.setMemoryProvider = setMemoryProvider;
exports.getMemoryProvider = getMemoryProvider;
exports.tryGetMemoryProvider = tryGetMemoryProvider;
const sessionContext_1 = require("../storage/sessionContext");
class MemoryScopeRegistry {
    scopes = new Map();
    register(scope) {
        const id = scope.id.trim();
        if (!id)
            throw new Error('MemoryScope.id is required');
        this.scopes.set(id, scope);
        return {
            dispose: () => {
                this.scopes.delete(id);
            },
        };
    }
    list() {
        return [...this.scopes.values()];
    }
    get(id) {
        return this.scopes.get(id);
    }
}
exports.MemoryScopeRegistry = MemoryScopeRegistry;
let scopeRegistry;
let activeProvider;
function getMemoryScopeRegistry() {
    if (!scopeRegistry)
        scopeRegistry = new MemoryScopeRegistry();
    return scopeRegistry;
}
function setMemoryProvider(provider) {
    const session = (0, sessionContext_1.getSessionContext)();
    if (session)
        session.memoryProvider = provider;
    else
        activeProvider = provider;
}
function getMemoryProvider() {
    const provider = tryGetMemoryProvider();
    if (!provider) {
        throw new Error('Memory provider not initialized');
    }
    return provider;
}
/** Prefer active provider; if unset, return undefined (caller may use wiki directly). */
function tryGetMemoryProvider() {
    const fromSession = (0, sessionContext_1.getSessionContext)()?.memoryProvider;
    return fromSession ?? activeProvider;
}
//# sourceMappingURL=scopes.js.map