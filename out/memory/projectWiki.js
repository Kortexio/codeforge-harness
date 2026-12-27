"use strict";
/**
 * Project wiki + temporal facts — persisted under {workspace}/.CodeForge/memory/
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
exports.ProjectWikiStore = void 0;
exports.getProjectWikiStore = getProjectWikiStore;
exports.initProjectWiki = initProjectWiki;
exports.ensureProjectWiki = ensureProjectWiki;
const crypto = __importStar(require("crypto"));
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const sessionContext_1 = require("../storage/sessionContext");
class ProjectWikiStore {
    docs = new Map();
    facts = new Map();
    root;
    ready = false;
    async initialize(workspaceFolder) {
        this.root = await (0, paths_1.ensureDir)((0, paths_1.projectMemoryDir)(workspaceFolder));
        await this.load();
        this.ready = true;
    }
    isReady() {
        return this.ready;
    }
    filePath() {
        if (!this.root)
            throw new Error('ProjectWikiStore not initialized');
        return path.join(this.root, 'wiki.json');
    }
    async load() {
        this.docs.clear();
        this.facts.clear();
        try {
            const raw = await fs.readFile(this.filePath(), 'utf8');
            const data = JSON.parse(raw);
            for (const d of data.documents ?? [])
                this.docs.set(d.id, d);
            for (const f of data.facts ?? [])
                this.facts.set(f.id, f);
        }
        catch {
            /* empty */
        }
    }
    async save() {
        if (!this.root) {
            throw new Error('Project wiki is not initialized (no workspace memory root). Open a folder and retry.');
        }
        const data = {
            documents: Array.from(this.docs.values()),
            facts: Array.from(this.facts.values()),
        };
        await fs.writeFile(this.filePath(), JSON.stringify(data, null, 2), 'utf8');
    }
    ensureReady() {
        if (!this.ready || !this.root) {
            throw new Error('Project wiki is not initialized. Open a workspace folder before using wiki_write / wiki_fact.');
        }
    }
    listDocuments() {
        return Array.from(this.docs.values()).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    }
    getDocument(id) {
        return this.docs.get(id);
    }
    async upsertDocument(id, title, content, category = 'general') {
        this.ensureReady();
        const now = new Date().toISOString();
        const existing = this.docs.get(id);
        const doc = existing
            ? {
                ...existing,
                title,
                content,
                category,
                keywords: extractKeywords(content),
                summary: summarize(content),
                updatedAt: now,
            }
            : {
                id,
                title,
                content,
                category,
                keywords: extractKeywords(content),
                summary: summarize(content),
                createdAt: now,
                updatedAt: now,
            };
        this.docs.set(id, doc);
        await this.save();
        const mdPath = path.join(this.root, `${id.replace(/[^a-zA-Z0-9_-]/g, '_')}.md`);
        await fs.writeFile(mdPath, `# ${title}\n\n${content}\n`, 'utf8');
        return doc;
    }
    search(query, limit = 5) {
        const q = query.toLowerCase();
        const scored = this.listDocuments().map(d => {
            let score = 0;
            if (d.title.toLowerCase().includes(q))
                score += 5;
            if (d.content.toLowerCase().includes(q))
                score += 2;
            for (const k of d.keywords) {
                if (q.includes(k) || k.includes(q))
                    score += 1;
            }
            return { d, score };
        });
        return scored
            .filter(s => s.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, limit)
            .map(s => s.d);
    }
    async addFact(key, value, reason) {
        this.ensureReady();
        const now = new Date().toISOString();
        // Supersede any current fact with same key
        for (const f of this.facts.values()) {
            if (f.key === key && !f.validTo) {
                const newId = crypto.randomUUID();
                f.validTo = now;
                f.supersededBy = newId;
                f.reason = f.reason ?? reason;
                const next = {
                    id: newId,
                    key,
                    value,
                    validFrom: now,
                    reason,
                };
                this.facts.set(newId, next);
                await this.save();
                return next;
            }
        }
        const fact = {
            id: crypto.randomUUID(),
            key,
            value,
            validFrom: now,
            reason,
        };
        this.facts.set(fact.id, fact);
        await this.save();
        return fact;
    }
    async supersedeFact(factId, newValue, reason) {
        const old = this.facts.get(factId);
        if (!old)
            return undefined;
        return this.addFact(old.key, newValue, reason ?? `supersede ${factId}`);
    }
    currentFacts(asOf = new Date()) {
        const t = asOf.toISOString();
        return Array.from(this.facts.values()).filter(f => f.validFrom <= t && (!f.validTo || f.validTo > t));
    }
    formatForPrompt(maxChars = 3000) {
        const docs = this.listDocuments().slice(0, 8);
        const facts = this.currentFacts().slice(0, 30);
        if (!docs.length && !facts.length)
            return '';
        const parts = [
            '## PROJECT WIKI',
            facts.length
                ? `### Current facts\n${facts.map(f => `- ${f.key}: ${f.value}`).join('\n')}`
                : '',
            docs.length
                ? `### Documents\n${docs
                    .map(d => `#### ${d.title}\n${d.summary || d.content.slice(0, 400)}`)
                    .join('\n\n')}`
                : '',
        ].filter(Boolean);
        let out = parts.join('\n\n');
        if (out.length > maxChars)
            out = out.slice(0, maxChars) + '\n…[project wiki truncated]';
        return out;
    }
}
exports.ProjectWikiStore = ProjectWikiStore;
function extractKeywords(content) {
    const words = content
        .toLowerCase()
        .replace(/[^a-z0-9_\-./]+/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 3);
    return Array.from(new Set(words)).slice(0, 24);
}
function summarize(content) {
    const line = content.split(/\r?\n/).find(l => l.trim()) ?? '';
    return line.slice(0, 160);
}
const projectWikiSlots = new Map();
const projectWikiFallback = { value: undefined };
function getProjectWikiStore() {
    return (0, sessionContext_1.sessionBound)(projectWikiSlots, projectWikiFallback, () => new ProjectWikiStore());
}
async function initProjectWiki(workspaceFolder) {
    const store = getProjectWikiStore();
    await store.initialize(workspaceFolder);
    return store;
}
/** Ensure wiki is bound to the current workspace (no-op if already ready for that root). */
async function ensureProjectWiki(workspaceFolder) {
    const store = getProjectWikiStore();
    if (!store.isReady() || workspaceFolder) {
        await store.initialize(workspaceFolder);
    }
    return store;
}
//# sourceMappingURL=projectWiki.js.map