"use strict";
/**
 * Canonical CodeForge on-disk layout.
 *
 * ~/.CodeForge/
 *   ai/state.db        # sessions, messages, checkpoints, FTS, plan links, AI line hashes
 *   ai/sessions/{id}/  # legacy session.json, imported into state.db (not renamed)
 *   ai/mcps/<server>/  # tool name, description, inputSchema (never env or headers)
 *   ai/memory/{wsHash}/
 *   ai/artifacts/
 *   ai/traces/
 *   ai/policies/
 *   ai/settings.json   # shared servers/models/MCP (install + vscode:dev)
 *   ai/prefs.json      # shared agent and update preferences
 *   projects/{wsHash}/transcripts/
 *   projects/{wsHash}/terminals/
 *   skills/
 *   rules/
 *   agents/
 *   automations/
 *   cli-config.json
 *   hooks.json + hooks/
 *   code-index/{wsHash}/
 *   model-cache/
 * {workspace}/.CodeForge/
 *   memory/records/    # gitignored checkpoints; plan.md points at the current plan
 *   plans/<id>.plan.md # user-editable plan; plans/.gitignore ignores the tree
 *   tool-output/
 *   canvas/
 *   skills/ rules/ agents/ hooks.json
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
exports.homeRoot = homeRoot;
exports.workspaceRoot = workspaceRoot;
exports.workspaceHash = workspaceHash;
exports.sessionsDir = sessionsDir;
exports.sessionDir = sessionDir;
exports.artifactsDir = artifactsDir;
exports.tracesDir = tracesDir;
exports.policiesDir = policiesDir;
exports.skillsDir = skillsDir;
exports.rulesDir = rulesDir;
exports.hooksDir = hooksDir;
exports.agentsDir = agentsDir;
exports.automationsDir = automationsDir;
exports.cliConfigFile = cliConfigFile;
exports.canvasDir = canvasDir;
exports.aiSettingsFile = aiSettingsFile;
exports.modelProfileHome = modelProfileHome;
exports.modelProfilesRoot = modelProfilesRoot;
exports.modelSafeName = modelSafeName;
exports.modelProfileDir = modelProfileDir;
exports.codeIndexDir = codeIndexDir;
exports.modelCacheDir = modelCacheDir;
exports.projectMemoryDir = projectMemoryDir;
exports.sessionWikiDir = sessionWikiDir;
exports.ensureDir = ensureDir;
exports.ensureHomeLayout = ensureHomeLayout;
const crypto = __importStar(require("crypto"));
const fs = __importStar(require("fs/promises"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const sessionContext_1 = require("./sessionContext");
function homeRoot() {
    const fromSession = (0, sessionContext_1.getSessionContext)()?.home?.trim();
    if (fromSession)
        return fromSession;
    return process.env.CODEFORGE_HOME?.trim() || path.join(os.homedir(), '.CodeForge');
}
function workspaceRoot(workspaceFolder) {
    if (!workspaceFolder)
        return undefined;
    return path.join(workspaceFolder, '.CodeForge');
}
function workspaceHash(workspaceFolder) {
    return crypto.createHash('sha256').update(workspaceFolder.replace(/\\/g, '/').toLowerCase()).digest('hex').slice(0, 16);
}
function sessionsDir() {
    return path.join(homeRoot(), 'ai', 'sessions');
}
function sessionDir(sessionId) {
    return path.join(sessionsDir(), sessionId);
}
function artifactsDir() {
    return path.join(homeRoot(), 'ai', 'artifacts');
}
function tracesDir() {
    return path.join(homeRoot(), 'ai', 'traces');
}
function policiesDir() {
    return path.join(homeRoot(), 'ai', 'policies');
}
function skillsDir() {
    return path.join(homeRoot(), 'skills');
}
function rulesDir() {
    return path.join(homeRoot(), 'rules');
}
function hooksDir() {
    return path.join(homeRoot(), 'hooks');
}
function agentsDir() {
    return path.join(homeRoot(), 'agents');
}
function automationsDir() {
    return path.join(homeRoot(), 'automations');
}
function cliConfigFile() {
    return path.join(homeRoot(), 'cli-config.json');
}
function canvasDir(workspaceFolder) {
    return path.join(workspaceFolder, '.CodeForge', 'canvas');
}
/** Shared AI servers/models/MCP across install + vscode:dev profiles. */
function aiSettingsFile() {
    return path.join(homeRoot(), 'ai', 'settings.json');
}
/**
 * Root for per-model profiles and protocol rollups.
 * Independent of CODEFORGE_HOME (bench uses a temp home). Override with
 * CODEFORGE_MODEL_PROFILE_HOME for tests.
 */
function modelProfileHome() {
    const fromSession = (0, sessionContext_1.getSessionContext)()?.profileHome?.trim();
    if (fromSession)
        return fromSession;
    return process.env.CODEFORGE_MODEL_PROFILE_HOME?.trim() || path.join(os.homedir(), '.CodeForge');
}
function modelProfilesRoot() {
    return path.join(modelProfileHome(), 'ai', 'model-profiles');
}
/** Safe directory segment for a model or server id. */
function modelSafeName(raw) {
    return String(raw ?? '')
        .trim()
        .replace(/[^\w.-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 120) || 'unknown';
}
function modelProfileDir(serverId, model) {
    return path.join(modelProfilesRoot(), modelSafeName(serverId), modelSafeName(model));
}
function codeIndexDir(workspaceFolder) {
    return path.join(homeRoot(), 'code-index', workspaceHash(workspaceFolder));
}
function modelCacheDir() {
    return path.join(homeRoot(), 'model-cache');
}
/** Project memory lives in the workspace when available; falls back to ~/.CodeForge/ai/memory/{hash}. */
function projectMemoryDir(workspaceFolder) {
    if (workspaceFolder) {
        return path.join(workspaceFolder, '.CodeForge', 'memory');
    }
    return path.join(homeRoot(), 'ai', 'memory', 'default');
}
function sessionWikiDir(sessionId) {
    return path.join(sessionDir(sessionId), 'wiki');
}
async function ensureDir(dir) {
    await fs.mkdir(dir, { recursive: true });
    return dir;
}
/** Create the top-level home layout (idempotent). */
async function ensureHomeLayout() {
    await Promise.all([
        ensureDir(sessionsDir()),
        ensureDir(artifactsDir()),
        ensureDir(tracesDir()),
        ensureDir(policiesDir()),
        ensureDir(skillsDir()),
        ensureDir(rulesDir()),
        ensureDir(hooksDir()),
        ensureDir(agentsDir()),
        ensureDir(automationsDir()),
        ensureDir(path.join(homeRoot(), 'ai')),
        ensureDir(modelCacheDir()),
        ensureDir(path.join(homeRoot(), 'ai', 'memory')),
        ensureDir(path.join(homeRoot(), 'code-index')),
    ]);
}
//# sourceMappingURL=paths.js.map