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
exports.collectGitPatch = collectGitPatch;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
function sleepMs(ms) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function git(workspace, args) {
    let last = { ok: false, stdout: '', stderr: '' };
    for (let attempt = 0; attempt < 25; attempt++) {
        const r = (0, child_process_1.spawnSync)('git', ['-C', workspace, ...args], { encoding: 'utf8' });
        last = {
            ok: r.status === 0,
            stdout: r.stdout || '',
            stderr: r.stderr || '',
        };
        if (last.ok)
            return last;
        if (!/index\.lock/i.test(last.stderr))
            return last;
        sleepMs(40 * (attempt + 1));
    }
    return last;
}
/** Unified diff of tracked and untracked files after a harness run. */
function collectGitPatch(workspace, opts = {}) {
    if (!fs.existsSync(path.join(workspace, '.git'))) {
        return { patch: '', error: 'workspace is not a git repository' };
    }
    const intent = git(workspace, ['add', '-N', '.']);
    if (!intent.ok) {
        return { patch: '', error: intent.stderr.trim() || 'git add -N failed' };
    }
    const exclude = (opts.exclude || []).flatMap(prefix => {
        const clean = prefix.replace(/\\/g, '/').replace(/\/+$/, '');
        return [`:(exclude)${clean}`, `:(exclude)${clean}/**`];
    });
    const diff = git(workspace, ['diff', '--binary', '--no-color', '--', '.', ...exclude]);
    git(workspace, ['reset', '-q']);
    if (!diff.ok) {
        return { patch: '', error: diff.stderr.trim() || 'git diff failed' };
    }
    return { patch: diff.stdout };
}
//# sourceMappingURL=gitPatch.js.map