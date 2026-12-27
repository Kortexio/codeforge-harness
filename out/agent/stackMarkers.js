"use strict";
/**
 * Workspace stack detection from marker files only (never from commands the model ran).
 * Pure Node `fs` so the headless bench sees the same result as the IDE.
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
exports.STACK_MARKERS = void 0;
exports.workspaceHasBuildMarkers = workspaceHasBuildMarkers;
exports.markerForFile = markerForFile;
exports.detectWorkspaceStacks = detectWorkspaceStacks;
exports.filterToolsForStacks = filterToolsForStacks;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
exports.STACK_MARKERS = [
    { test: /^package\.json$/i, hint: 'Node (package.json)', stack: 'node' },
    { test: /\.csproj$/i, hint: '.NET project', stack: 'dotnet' },
    { test: /\.(sln|slnx)$/i, hint: '.NET solution', stack: 'dotnet' },
    { test: /^Cargo\.toml$/i, hint: 'Rust (Cargo.toml)', stack: 'rust' },
    { test: /^pyproject\.toml$/i, hint: 'Python (pyproject.toml)', stack: 'python' },
    { test: /^requirements\.txt$/i, hint: 'Python (requirements.txt)', stack: 'python' },
    { test: /^go\.mod$/i, hint: 'Go (go.mod)', stack: 'go' },
    { test: /^pom\.xml$/i, hint: 'Java (Maven pom.xml)', stack: 'java' },
    { test: /^build\.gradle(\.kts)?$/i, hint: 'JVM (Gradle)', stack: 'java' },
    { test: /^Gemfile$/i, hint: 'Ruby (Gemfile)', stack: 'ruby' },
    { test: /^composer\.json$/i, hint: 'PHP (composer.json)', stack: 'php' },
];
const SKIP_DIRS = new Set([
    'node_modules',
    'bin',
    'obj',
    '.git',
    'dist',
    'out',
    'build',
    'target',
    '.venv',
    'venv',
    '__pycache__',
    '.CodeForge',
    '.vscode',
    'coverage',
]);
/** True when the workspace has a build/test marker (package.json, csproj, Cargo.toml, …). */
async function workspaceHasBuildMarkers(workspaceRoot) {
    const found = await detectWorkspaceStacks(workspaceRoot);
    return found.stacks.size > 0;
}
function markerForFile(fileName) {
    return exports.STACK_MARKERS.find(m => m.test.test(fileName));
}
/** Breadth-first scan of the workspace for marker files, up to `maxDepth` levels below the root. */
async function detectWorkspaceStacks(workspaceRoot, opts = {}) {
    const result = { stacks: new Set(), hints: [], projectDirs: [] };
    if (!workspaceRoot)
        return result;
    const maxDepth = opts.maxDepth ?? 3;
    const maxHints = opts.maxHints ?? 12;
    let frontier = [{ abs: workspaceRoot, rel: '' }];
    for (let depth = 0; depth <= maxDepth && frontier.length; depth++) {
        const next = [];
        for (const dir of frontier) {
            let entries;
            try {
                entries = await fs.readdir(dir.abs, { withFileTypes: true });
            }
            catch {
                continue;
            }
            let dirHasMarker = false;
            for (const e of entries) {
                const rel = dir.rel ? `${dir.rel}/${e.name}` : e.name;
                if (e.isDirectory()) {
                    if (!SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) {
                        next.push({ abs: path.join(dir.abs, e.name), rel });
                    }
                    continue;
                }
                const marker = markerForFile(e.name);
                if (!marker)
                    continue;
                result.stacks.add(marker.stack);
                dirHasMarker = true;
                if (result.hints.length < maxHints)
                    result.hints.push(`${marker.hint}: ${rel}`);
            }
            if (dirHasMarker)
                result.projectDirs.push(dir.rel || '.');
        }
        frontier = next;
    }
    return result;
}
/** Tools that only make sense for one stack, keyed by tool name. */
const STACK_TOOLS = { dotnet: 'dotnet' };
/** Drop stack-specific tools whose stack has no marker in the workspace. */
function filterToolsForStacks(names, stacks) {
    return names.filter(n => {
        const stack = STACK_TOOLS[n];
        return !stack || stacks.has(stack);
    });
}
//# sourceMappingURL=stackMarkers.js.map