"use strict";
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
exports.loadCatalogLlm = loadCatalogLlm;
exports.catalogWeakProfile = catalogWeakProfile;
exports.catalogRunLimits = catalogRunLimits;
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const diskSecrets_1 = require("./diskSecrets");
function catalogDir() {
    return path.join(os.homedir(), '.CodeForge', 'ai');
}
function loadCatalogLlm(opts = {}) {
    const settingsFile = path.join(catalogDir(), 'settings.json');
    if (!fs.existsSync(settingsFile)) {
        throw new Error(`NotRun: settings file missing: ${settingsFile}`);
    }
    const state = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    const serverId = opts.serverId?.trim() || state.activeServerId;
    const server = (state.servers || []).find(s => s.id === serverId && s.enabled !== false);
    if (!server?.baseUrl?.trim()) {
        throw new Error(`NotRun: no usable active server (id=${serverId || 'none'})`);
    }
    const model = opts.model?.trim() ||
        (state.activeServerId === server.id ? state.activeModel : undefined) ||
        server.models?.[0];
    if (!model?.trim()) {
        throw new Error(`NotRun: no model selected on server ${server.name || server.id}`);
    }
    return {
        provider: server.kind || 'openai',
        apiKey: server.apiKey || (0, diskSecrets_1.serverApiKey)(server.id || '') || process.env.CODEFORGE_API_KEY || '',
        baseUrl: server.baseUrl.replace(/\/$/, ''),
        model,
        numCtx: server.numCtx && server.numCtx > 0 ? server.numCtx : 32768,
        forceJson: server.forceJson === true,
        serverId: server.id,
        serverName: server.name,
        sampling: server.sampling,
    };
}
/** Same weak/strong switch the CodeForge chat uses (`codeforge.ai.weakModelMode`). */
function catalogWeakProfile() {
    const prefsFile = path.join(catalogDir(), 'prefs.json');
    if (!fs.existsSync(prefsFile))
        return false;
    const prefs = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    const mode = String(prefs['codeforge.ai.weakModelMode'] ?? 'off');
    return mode === 'on' || mode === 'force';
}
function catalogRunLimits() {
    const prefsFile = path.join(catalogDir(), 'prefs.json');
    if (!fs.existsSync(prefsFile))
        return { maxSteps: 200, hardCap: 500 };
    const prefs = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    const maxSteps = Number(prefs['codeforge.ai.agentCheckpointSteps']);
    const hardCap = Number(prefs['codeforge.ai.agentHardCap']);
    return {
        maxSteps: Number.isFinite(maxSteps) && maxSteps > 0 ? Math.floor(maxSteps) : 200,
        hardCap: Number.isFinite(hardCap) && hardCap > 0 ? Math.floor(hardCap) : 500,
    };
}
//# sourceMappingURL=catalogLlm.js.map