"use strict";
/**
 * Session wiki — Markdown pages + working memory that survive compaction.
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
exports.SessionWikiStore = void 0;
exports.emptySessionWiki = emptySessionWiki;
exports.getSessionWikiStore = getSessionWikiStore;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const sessionContext_1 = require("../storage/sessionContext");
const stableFacts_1 = require("../agent/stableFacts");
function emptyWorking(objective = '') {
    return {
        objective,
        plan: [],
        recentTools: [],
        blockers: [],
        items: [],
    };
}
function emptySessionWiki(sessionId, objective = '') {
    return {
        sessionId,
        pages: [],
        workingMemory: emptyWorking(objective),
        stableFacts: (0, stableFacts_1.normalizeFacts)(),
        index: `# Session\n\nObjective: ${objective || '(none)'}`,
        updatedAt: new Date().toISOString(),
    };
}
class SessionWikiStore {
    cache = new Map();
    async load(sessionId) {
        const cached = this.cache.get(sessionId);
        if (cached)
            return cached;
        const dir = (0, paths_1.sessionWikiDir)(sessionId);
        const metaPath = path.join(dir, 'wiki.json');
        try {
            const raw = await fs.readFile(metaPath, 'utf8');
            const parsed = JSON.parse(raw);
            parsed.stableFacts = (0, stableFacts_1.normalizeFacts)(parsed.stableFacts);
            parsed.workingMemory = { ...emptyWorking(), ...parsed.workingMemory };
            parsed.pages = parsed.pages ?? [];
            this.cache.set(sessionId, parsed);
            return parsed;
        }
        catch {
            const fresh = emptySessionWiki(sessionId);
            this.cache.set(sessionId, fresh);
            return fresh;
        }
    }
    async save(wiki) {
        wiki.updatedAt = new Date().toISOString();
        const dir = await (0, paths_1.ensureDir)((0, paths_1.sessionWikiDir)(wiki.sessionId));
        await fs.writeFile(path.join(dir, 'wiki.json'), JSON.stringify(wiki, null, 2), 'utf8');
        for (const page of wiki.pages) {
            const safe = page.id.replace(/[^a-zA-Z0-9_-]/g, '_');
            await fs.writeFile(path.join(dir, `${safe}.md`), page.content, 'utf8');
        }
        this.cache.set(wiki.sessionId, wiki);
    }
    async ensure(sessionId, objective) {
        const wiki = await this.load(sessionId);
        if (objective && !wiki.workingMemory.objective) {
            wiki.workingMemory.objective = objective;
            wiki.index = `# Session\n\nObjective: ${objective}`;
            await this.save(wiki);
        }
        return wiki;
    }
    async upsertPage(sessionId, id, title, content) {
        const wiki = await this.load(sessionId);
        const now = new Date().toISOString();
        const existing = wiki.pages.find(p => p.id === id);
        if (existing) {
            existing.title = title;
            existing.content = content;
            existing.updatedAt = now;
        }
        else {
            wiki.pages.push({ id, title, content, updatedAt: now });
        }
        await this.save(wiki);
        return wiki.pages.find(p => p.id === id);
    }
    async setWorkingMemory(sessionId, patch) {
        const wiki = await this.load(sessionId);
        wiki.workingMemory = { ...wiki.workingMemory, ...patch };
        if (patch.recentTools) {
            wiki.workingMemory.recentTools = patch.recentTools.slice(-20);
        }
        await this.save(wiki);
        return wiki.workingMemory;
    }
    async pushTool(sessionId, toolName) {
        const wiki = await this.load(sessionId);
        wiki.workingMemory.recentTools = [...wiki.workingMemory.recentTools, toolName].slice(-20);
        await this.save(wiki);
    }
    async setStableFacts(sessionId, facts) {
        const wiki = await this.load(sessionId);
        wiki.stableFacts = (0, stableFacts_1.normalizeFacts)(facts);
        await this.upsertPage(sessionId, 'stable-facts', 'Stable Facts', (0, stableFacts_1.formatStableFactsBlock)(wiki.stableFacts) || '_empty_');
        await this.save(wiki);
    }
    formatForPrompt(wiki, maxChars = 4000) {
        const wm = wiki.workingMemory;
        const pages = wiki.pages
            .filter(p => p.id !== 'stable-facts')
            .slice(0, 6)
            .map(p => `#### ${p.title}\n${p.content.slice(0, 800)}`)
            .join('\n\n');
        const parts = [
            '## SESSION WIKI',
            wm.objective ? `**Objective:** ${wm.objective}` : '',
            wm.plan.length ? `**Plan:**\n${wm.plan.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : '',
            wm.blockers.length ? `**Blockers:** ${wm.blockers.join('; ')}` : '',
            wm.recentTools.length ? `**Recent tools:** ${wm.recentTools.slice(-8).join(', ')}` : '',
            (0, stableFacts_1.formatStableFactsBlock)(wiki.stableFacts),
            pages ? `### Pages\n${pages}` : '',
        ].filter(Boolean);
        let out = parts.join('\n\n');
        if (out.length > maxChars) {
            out = out.slice(0, maxChars) + '\n…[wiki truncated]';
        }
        return out;
    }
}
exports.SessionWikiStore = SessionWikiStore;
const wikiSlots = new Map();
const wikiFallback = { value: undefined };
function getSessionWikiStore() {
    return (0, sessionContext_1.sessionBound)(wikiSlots, wikiFallback, () => new SessionWikiStore());
}
//# sourceMappingURL=sessionWiki.js.map