"use strict";
/**
 * Agent and update preferences.
 * Keys marked included:false are absent from the configuration registry, so
 * vscode configuration.update throws. This file is the source of truth.
 * codeforge.ai.mode stays in workspace settings: that key is registered.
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
exports.UPDATE_PREF_KEYS = exports.AI_PREF_KEYS = void 0;
exports.aiPrefsFile = aiPrefsFile;
exports.resetAiPrefsCache = resetAiPrefsCache;
exports.readAiPref = readAiPref;
exports.readUpdatePref = readUpdatePref;
exports.writeAiPrefs = writeAiPrefs;
exports.writeUpdatePrefs = writeUpdatePrefs;
exports.migrateAiPrefsFromProfile = migrateAiPrefsFromProfile;
const fs = __importStar(require("fs"));
const fsp = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const vscode = __importStar(require("vscode"));
const paths_1 = require("../storage/paths");
const sessionContext_1 = require("../storage/sessionContext");
exports.AI_PREF_KEYS = [
    'enabled',
    'weakModelMode',
    'collapseToolCards',
    'autoApprove',
    'autoApproveEdits',
    'autoApproveBrowser',
    'allowAll',
    'confirmRunPython',
    'outsideWorkspaceWrites',
    'previewEdits',
    'protectExistingTests',
    'shellSandbox',
    'fullAgentFreedom',
    'traceLevel',
    'tabCompletion',
    'agentCheckpointSteps',
    'agentHardCap',
    'contextBudget',
    'embeddingBaseUrl',
    'embeddingModel',
    'semanticIndex',
    'retrieveRerank',
    'exploreSubagent',
    'toolGroups',
    'browserHeadless',
    'devServerUrl',
    'knowledgePrefetch',
    'maxParallelRuns',
    'computerInteractive',
    'provider',
    'baseUrl',
    'model',
    'apiKey',
];
exports.UPDATE_PREF_KEYS = [
    'checkOnStartup',
    'githubRepo',
    'apiBaseUrl',
    'downloadUrl',
    'currentVersion',
];
let cache;
let loadedFile = '';
function aiPrefsFile() {
    return path.join((0, paths_1.homeRoot)(), 'ai', 'prefs.json');
}
/** Jest runs that do not set CODEFORGE_HOME keep using the vscode mock config. */
function diskEnabled() {
    if (process.env.JEST_WORKER_ID && !(0, sessionContext_1.sessionHomeConfigured)()) {
        return false;
    }
    return true;
}
function load() {
    const file = aiPrefsFile();
    if (cache && loadedFile === file) {
        return cache;
    }
    loadedFile = file;
    cache = {};
    if (!diskEnabled()) {
        return cache;
    }
    try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            cache = raw;
        }
    }
    catch {
        cache = {};
    }
    return cache;
}
function resetAiPrefsCache() {
    cache = undefined;
    loadedFile = '';
}
function fullAi(key) {
    return key.startsWith('codeforge.') ? key : `codeforge.ai.${key}`;
}
function fullUpdate(key) {
    return key.startsWith('codeforge.') ? key : `codeforge.update.${key}`;
}
function readStored(fullKey) {
    const prefs = load();
    if (!Object.prototype.hasOwnProperty.call(prefs, fullKey)) {
        return undefined;
    }
    return prefs[fullKey];
}
function readAiPref(key, fallback) {
    if (key === 'mode') {
        const mode = vscode.workspace.getConfiguration('codeforge.ai').get('mode');
        return mode === undefined ? fallback : mode;
    }
    const stored = readStored(fullAi(key));
    if (stored !== undefined) {
        return stored;
    }
    const got = vscode.workspace.getConfiguration('codeforge.ai').get(key);
    return got === undefined ? fallback : got;
}
function readUpdatePref(key, fallback) {
    const stored = readStored(fullUpdate(key));
    if (stored !== undefined) {
        return stored;
    }
    const got = vscode.workspace.getConfiguration('codeforge.update').get(key);
    return got === undefined ? fallback : got;
}
async function persist(next) {
    cache = next;
    loadedFile = aiPrefsFile();
    if (!diskEnabled()) {
        return;
    }
    const file = aiPrefsFile();
    await (0, paths_1.ensureDir)(path.dirname(file));
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(next, null, 2), 'utf8');
    await fsp.rename(tmp, file);
}
async function writeAiPrefs(patch) {
    const next = { ...load() };
    for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) {
            continue;
        }
        next[fullAi(key)] = value;
    }
    await persist(next);
}
async function writeUpdatePrefs(patch) {
    const next = { ...load() };
    for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) {
            continue;
        }
        next[fullUpdate(key)] = value;
    }
    await persist(next);
}
function inspectedValue(section, key) {
    const inspected = vscode.workspace.getConfiguration(section).inspect(key);
    if (!inspected) {
        return undefined;
    }
    if (inspected.globalValue !== undefined) {
        return inspected.globalValue;
    }
    if (inspected.workspaceValue !== undefined) {
        return inspected.workspaceValue;
    }
    return inspected.workspaceFolderValue;
}
/**
 * Copy only keys the profile settings.json actually stores.
 * A key already in the shared file is left as-is.
 */
async function migrateAiPrefsFromProfile() {
    if (!diskEnabled()) {
        return;
    }
    const next = { ...load() };
    let changed = false;
    for (const key of exports.AI_PREF_KEYS) {
        const full = fullAi(key);
        if (Object.prototype.hasOwnProperty.call(next, full)) {
            continue;
        }
        const value = inspectedValue('codeforge.ai', key);
        if (value === undefined) {
            continue;
        }
        next[full] = value;
        changed = true;
    }
    for (const key of exports.UPDATE_PREF_KEYS) {
        const full = fullUpdate(key);
        if (Object.prototype.hasOwnProperty.call(next, full)) {
            continue;
        }
        const value = inspectedValue('codeforge.update', key);
        if (value === undefined) {
            continue;
        }
        next[full] = value;
        changed = true;
    }
    if (changed) {
        await persist(next);
    }
}
//# sourceMappingURL=agentPrefs.js.map