"use strict";
/**
 * Artifacts store — large tool/LLM outputs on disk with prompt handles.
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
exports.ArtifactStore = void 0;
exports.getArtifactStore = getArtifactStore;
const crypto = __importStar(require("crypto"));
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("./paths");
const sessionContext_1 = require("./sessionContext");
const clip_1 = require("../agent/clip");
const INDEX = 'index.json';
class ArtifactStore {
    index = [];
    loaded = false;
    async ensureLoaded() {
        if (this.loaded)
            return;
        await (0, paths_1.ensureDir)((0, paths_1.artifactsDir)());
        try {
            const raw = await fs.readFile(path.join((0, paths_1.artifactsDir)(), INDEX), 'utf8');
            this.index = JSON.parse(raw);
        }
        catch {
            this.index = [];
        }
        this.loaded = true;
    }
    async persistIndex() {
        await (0, paths_1.ensureDir)((0, paths_1.artifactsDir)());
        await fs.writeFile(path.join((0, paths_1.artifactsDir)(), INDEX), JSON.stringify(this.index.slice(-500), null, 2), 'utf8');
    }
    async create(type, name, content, sessionId) {
        await this.ensureLoaded();
        const id = crypto.randomUUID();
        const safe = name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
        const fileName = `${id.slice(0, 8)}-${safe}`;
        const filePath = path.join((0, paths_1.artifactsDir)(), fileName);
        const buf = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
        await fs.writeFile(filePath, buf);
        const meta = {
            id,
            name,
            type,
            path: filePath,
            bytes: buf.byteLength,
            createdAt: new Date().toISOString(),
            sessionId,
        };
        this.index.push(meta);
        await this.persistIndex();
        return meta;
    }
    /**
     * If content exceeds maxChars, persist full body and return excerpt + handle for the prompt.
     */
    async maybeSpill(content, opts) {
        if (content.length <= opts.maxChars) {
            return { text: content };
        }
        const artifact = await this.create(opts.type ?? 'tool-output', opts.name, content, opts.sessionId);
        const pointer = `\n…[full output (${content.length} chars) saved to ${artifact.path}]`;
        const budget = Math.max(500, opts.maxChars - pointer.length);
        const excerpt = (0, clip_1.clipToolOutput)(opts.name.split('-')[0], content, budget) + pointer;
        return { text: excerpt, artifact };
    }
    async read(id) {
        await this.ensureLoaded();
        const meta = this.index.find(a => a.id === id);
        if (!meta)
            return undefined;
        return fs.readFile(meta.path, 'utf8');
    }
    list(sessionId) {
        return this.index.filter(a => !sessionId || a.sessionId === sessionId);
    }
}
exports.ArtifactStore = ArtifactStore;
const artifactSlots = new Map();
const artifactFallback = { value: undefined };
function getArtifactStore() {
    return (0, sessionContext_1.sessionBound)(artifactSlots, artifactFallback, () => new ArtifactStore());
}
//# sourceMappingURL=artifacts.js.map