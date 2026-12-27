"use strict";
/**
 * Debounced workspace index + optional semantic embedding refresh.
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
exports.onWorkspaceIndexReady = void 0;
exports.refreshWorkspaceIndex = refreshWorkspaceIndex;
exports.startWorkspaceIndexWatcher = startWorkspaceIndexWatcher;
exports.stopWorkspaceIndexWatcherForTests = stopWorkspaceIndexWatcherForTests;
const vscode = __importStar(require("vscode"));
const agentPrefs_1 = require("../settings/agentPrefs");
const embeddingGate_1 = require("./embeddingGate");
const embeddings_1 = require("./embeddings");
const workspaceIndex_1 = require("./workspaceIndex");
const harnessPaths_1 = require("../agent/harnessPaths");
const DEBOUNCE_MS = 5000;
/** First background embedding pass: after the lexical index has settled, once the process is idle. */
const EMBED_IDLE_DELAY_MS = 60_000;
const EMBED_BUSY_RETRY_MS = 30_000;
let embedTimer;
let debounceTimer;
let watcher;
let embeddingInFlight = false;
const indexReadyEmitter = new vscode.EventEmitter();
/** Fires after each successful refresh (lexical ± embeddings). */
exports.onWorkspaceIndexReady = indexReadyEmitter.event;
function semanticIndexMode() {
    const v = (0, agentPrefs_1.readAiPref)('semanticIndex', 'auto');
    return v === 'off' ? 'off' : 'auto';
}
async function refreshWorkspaceIndex(opts) {
    const { indexed } = await (0, workspaceIndex_1.ensureWorkspaceIndex)();
    let embedded = 0;
    const mayEmbed = (0, embeddingGate_1.canRunBackgroundEmbeddings)({
        mode: semanticIndexMode(),
        hasEndpoint: (0, embeddings_1.hasEmbeddingsEndpoint)(),
    });
    if (opts?.embeddings !== false && mayEmbed && !embeddingInFlight) {
        embeddingInFlight = true;
        try {
            embedded = await (0, workspaceIndex_1.indexEmbeddings)(3000, false);
        }
        catch {
            embedded = 0;
        }
        finally {
            embeddingInFlight = false;
        }
    }
    const result = { indexed: indexed || (0, workspaceIndex_1.getIndexedCount)(), embedded };
    indexReadyEmitter.fire(result);
    return result;
}
/** Embeddings wait for an idle process and a separate endpoint; without one nothing is scheduled. */
function scheduleEmbeddingPass(delayMs) {
    if (embedTimer)
        clearTimeout(embedTimer);
    embedTimer = setTimeout(() => {
        embedTimer = undefined;
        const mode = semanticIndexMode();
        const hasEndpoint = (0, embeddings_1.hasEmbeddingsEndpoint)();
        if (!hasEndpoint || mode !== 'auto')
            return;
        if (!(0, embeddingGate_1.canRunBackgroundEmbeddings)({ mode, hasEndpoint })) {
            scheduleEmbeddingPass(EMBED_BUSY_RETRY_MS);
            return;
        }
        void refreshWorkspaceIndex({ embeddings: true });
    }, delayMs);
}
function scheduleRefresh() {
    if (semanticIndexMode() === 'off')
        return;
    if (debounceTimer)
        clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
        void refreshWorkspaceIndex({ embeddings: true });
    }, DEBOUNCE_MS);
}
/** Start FileSystemWatcher + initial index. Returns disposables. */
function startWorkspaceIndexWatcher(context) {
    const disposables = [];
    disposables.push(indexReadyEmitter);
    void refreshWorkspaceIndex({ embeddings: false });
    scheduleEmbeddingPass(EMBED_IDLE_DELAY_MS);
    watcher?.dispose();
    watcher = vscode.workspace.createFileSystemWatcher('**/*.{ts,tsx,js,jsx,cs,py,go,rs,md}');
    disposables.push(watcher);
    const onFile = (uri) => {
        if ((0, harnessPaths_1.shouldIndexFileEvent)(uri.fsPath))
            scheduleRefresh();
    };
    disposables.push(watcher.onDidChange(onFile));
    disposables.push(watcher.onDidCreate(onFile));
    disposables.push(watcher.onDidDelete(onFile));
    disposables.push(vscode.workspace.onDidChangeConfiguration(e => {
        if (e.affectsConfiguration('codeforge.ai.semanticIndex')) {
            scheduleRefresh();
        }
    }));
    disposables.push(vscode.workspace.onDidChangeWorkspaceFolders(() => {
        void refreshWorkspaceIndex({ embeddings: true });
    }));
    for (const d of disposables) {
        context.subscriptions.push(d);
    }
    return disposables;
}
function stopWorkspaceIndexWatcherForTests() {
    if (debounceTimer)
        clearTimeout(debounceTimer);
    debounceTimer = undefined;
    if (embedTimer)
        clearTimeout(embedTimer);
    embedTimer = undefined;
    watcher?.dispose();
    watcher = undefined;
}
//# sourceMappingURL=indexWatcher.js.map