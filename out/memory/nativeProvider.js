"use strict";
/**
 * Native wiki-backed memory provider (default for P0-6).
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.NativeWikiMemoryProvider = void 0;
exports.registerNativeMemoryScopes = registerNativeMemoryScopes;
const path = __importStar(require("path"));
const scopes_1 = require("./scopes");
const projectWiki_1 = require("./projectWiki");
const PROJECT_SCOPE = 'codeforge.project';
const SESSION_SCOPE = 'codeforge.session';
function registerNativeMemoryScopes(workspaceRoot) {
    const reg = (0, scopes_1.getMemoryScopeRegistry)();
    if (!reg.get(PROJECT_SCOPE)) {
        reg.register({
            id: PROJECT_SCOPE,
            title: 'Project wiki',
            resolveKey: ctx => ctx.workspaceRoot ?? workspaceRoot ?? 'default',
            storagePath: key => path.join(key, '.CodeForge', 'memory'),
            injectPolicy: 'always',
        });
    }
    if (!reg.get(SESSION_SCOPE)) {
        reg.register({
            id: SESSION_SCOPE,
            title: 'Session wiki',
            resolveKey: ctx => ctx.sessionId ?? 'session',
            storagePath: key => path.join('sessions', key),
            injectPolicy: 'when-relevant',
        });
    }
}
class NativeWikiMemoryProvider {
    workspaceRoot;
    constructor(workspaceRoot) {
        this.workspaceRoot = workspaceRoot;
    }
    async read(scope, key, page) {
        if (scope === PROJECT_SCOPE || scope.startsWith('codeforge.')) {
            if (this.workspaceRoot) {
                await (0, projectWiki_1.ensureProjectWiki)(this.workspaceRoot);
            }
            const wiki = (0, projectWiki_1.getProjectWikiStore)();
            if (!wiki.isReady())
                return undefined;
            const id = page ?? key;
            if (!id) {
                return wiki
                    .listDocuments()
                    .map(d => `- ${d.id}: ${d.title}`)
                    .join('\n');
            }
            const doc = wiki.getDocument(id);
            return doc ? `# ${doc.title}\n\n${doc.content}` : undefined;
        }
        return undefined;
    }
    async write(scope, key, page, content) {
        if (this.workspaceRoot) {
            await (0, projectWiki_1.ensureProjectWiki)(this.workspaceRoot);
        }
        const wiki = (0, projectWiki_1.getProjectWikiStore)();
        await wiki.upsertDocument(page || key, page || key, content, scope);
    }
    search(query, _scopes) {
        try {
            const wiki = (0, projectWiki_1.getProjectWikiStore)();
            if (!wiki.isReady())
                return Promise.resolve([]);
            return Promise.resolve(wiki.search(query, 8).map(d => ({
                scope: PROJECT_SCOPE,
                key: d.id,
                page: d.id,
                title: d.title,
                snippet: d.summary || d.content.slice(0, 300),
            })));
        }
        catch {
            return Promise.resolve([]);
        }
    }
    async fact(scope, _key, fact) {
        if (this.workspaceRoot) {
            await (0, projectWiki_1.ensureProjectWiki)(this.workspaceRoot);
        }
        await (0, projectWiki_1.getProjectWikiStore)().addFact(fact.key, fact.value, fact.reason);
    }
    async forget(_scope, _key, _page) {
        // Project wiki has no delete API yet — no-op to satisfy IMemoryProvider.
    }
}
exports.NativeWikiMemoryProvider = NativeWikiMemoryProvider;
//# sourceMappingURL=nativeProvider.js.map