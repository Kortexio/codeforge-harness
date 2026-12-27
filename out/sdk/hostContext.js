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
exports.packageRoot = packageRoot;
exports.fakeExtensionContext = fakeExtensionContext;
exports.defaultHarnessConfig = defaultHarnessConfig;
exports.catalogHomeDir = catalogHomeDir;
exports.tmpHomePrefix = tmpHomePrefix;
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const diskSecrets_1 = require("./diskSecrets");
/** Repo / package root. Works from `out/sdk` and from ts-jest under `src/nodejs/sdk`. */
function packageRoot() {
    let dir = __dirname;
    for (let i = 0; i < 8; i++) {
        if (fs.existsSync(path.join(dir, 'package.json')) && fs.existsSync(path.join(dir, 'bin', 'cli.mjs'))) {
            return dir;
        }
        const parent = path.dirname(dir);
        if (parent === dir)
            break;
        dir = parent;
    }
    return path.resolve(__dirname, '..', '..');
}
function fakeExtensionContext() {
    const store = new Map();
    const root = packageRoot();
    return {
        subscriptions: [],
        workspaceState: {
            get: (k, d) => (store.has(`ws:${k}`) ? store.get(`ws:${k}`) : d),
            update: async (k, v) => {
                store.set(`ws:${k}`, v);
            },
            keys: () => [...store.keys()].filter(k => k.startsWith('ws:')).map(k => k.slice(3)),
        },
        globalState: {
            get: (k, d) => (store.has(`g:${k}`) ? store.get(`g:${k}`) : d),
            update: async (k, v) => {
                store.set(`g:${k}`, v);
            },
            keys: () => [...store.keys()].filter(k => k.startsWith('g:')).map(k => k.slice(2)),
            setKeysForSync: () => undefined,
        },
        extensionUri: { fsPath: root },
        extensionPath: root,
        storageUri: undefined,
        globalStorageUri: { fsPath: (0, paths_1.homeRoot)() },
        logUri: { fsPath: (0, paths_1.homeRoot)() },
        storagePath: undefined,
        globalStoragePath: (0, paths_1.homeRoot)(),
        logPath: (0, paths_1.homeRoot)(),
        extensionMode: 3,
        secrets: {
            get: async (key) => (0, diskSecrets_1.secretGet)(key),
            store: async (key, value) => {
                await (0, diskSecrets_1.secretStore)(key, value);
            },
            delete: async (key) => {
                await (0, diskSecrets_1.secretDelete)(key);
            },
            onDidChange: () => ({ dispose() { } }),
        },
        environmentVariableCollection: {},
        extension: {},
        asAbsolutePath: (p) => path.join(root, p),
        languageModelAccessInformation: {},
    };
}
function defaultHarnessConfig(numCtx, weak) {
    return {
        'codeforge.ai.autoApproveEdits': true,
        'codeforge.ai.autoApprove': [
            'shell',
            'dotnet',
            'edit',
            'write',
            'apply_patch',
            'delete',
            'rename',
            'git_add',
            'git_commit',
        ],
        'codeforge.ai.contextBudget': numCtx,
        'codeforge.ai.previewEdits': false,
        'codeforge.ai.weakModelMode': weak ? 'on' : 'off',
        'codeforge.ai.shellSandbox': 'unrestricted',
        'codeforge.ai.fullAgentFreedom': true,
        'codeforge.ai.knowledgePrefetch': false,
        'codeforge.ai.browserHeadless': true,
        'codeforge.ai.computerInteractive': false,
    };
}
function catalogHomeDir() {
    return path.join(os.homedir(), '.CodeForge');
}
function tmpHomePrefix() {
    return path.join(os.tmpdir(), 'cf-harness-home-');
}
//# sourceMappingURL=hostContext.js.map