"use strict";
/**
 * Custom subagents from .CodeForge/agents and ~/.CodeForge/agents.
 * Each file is markdown with YAML frontmatter: name, description.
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
exports.loadCustomAgents = loadCustomAgents;
exports.findCustomAgent = findCustomAgent;
exports.homeAgentsDir = homeAgentsDir;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
function parseFrontmatter(raw) {
    const text = raw.replace(/^\uFEFF/, '');
    if (!text.startsWith('---'))
        return { meta: {}, body: text.trim() };
    const end = text.indexOf('\n---', 3);
    if (end < 0)
        return { meta: {}, body: text.trim() };
    const yaml = text.slice(3, end).trim();
    const body = text.slice(end + 4).trim();
    const meta = {};
    for (const line of yaml.split(/\r?\n/)) {
        const m = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
        if (!m)
            continue;
        meta[m[1]] = m[2].replace(/^['"]|['"]$/g, '').trim();
    }
    return { meta, body };
}
async function readAgentFile(filePath, fallbackName) {
    try {
        const raw = await fs.readFile(filePath, 'utf8');
        const parsed = parseFrontmatter(raw);
        const name = (parsed.meta.name || fallbackName).trim().toLowerCase();
        if (!name)
            return undefined;
        return {
            name,
            description: parsed.meta.description || name,
            prompt: parsed.body,
            filePath,
        };
    }
    catch {
        return undefined;
    }
}
async function listAgentDir(dir) {
    let entries = [];
    try {
        entries = await fs.readdir(dir);
    }
    catch {
        return [];
    }
    const out = [];
    for (const name of entries) {
        if (!name.toLowerCase().endsWith('.md'))
            continue;
        const agent = await readAgentFile(path.join(dir, name), name.replace(/\.md$/i, ''));
        if (agent)
            out.push(agent);
    }
    return out;
}
async function loadCustomAgents(workspaceRoot) {
    const dirs = [(0, paths_1.agentsDir)()];
    if (workspaceRoot)
        dirs.push(path.join(workspaceRoot, '.CodeForge', 'agents'));
    const seen = new Set();
    const out = [];
    for (const dir of dirs) {
        for (const agent of await listAgentDir(dir)) {
            if (seen.has(agent.name))
                continue;
            seen.add(agent.name);
            out.push(agent);
        }
    }
    return out;
}
async function findCustomAgent(mode, workspaceRoot) {
    const want = mode.trim().toLowerCase();
    if (!want)
        return undefined;
    const agents = await loadCustomAgents(workspaceRoot);
    return agents.find(a => a.name === want);
}
function homeAgentsDir() {
    return path.join((0, paths_1.homeRoot)(), 'agents');
}
//# sourceMappingURL=customAgents.js.map