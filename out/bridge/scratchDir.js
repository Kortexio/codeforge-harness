"use strict";
/**
 * Per-run scratch directory for one-off probes (outside the workspace, removed when the run ends).
 *
 * The agent runs a probe to check boundary values. Without a known place for it, every probe cost a
 * mkdir, a cleanup call, an approval dialog for each write outside the workspace, and path-quoting
 * retries. The harness owns this directory: writes inside it need no approval and the harness
 * deletes it when the run ends, so the model has no cleanup call to make.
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
exports.scratchRoot = scratchRoot;
exports.createScratchDir = createScratchDir;
exports.isInsideScratch = isInsideScratch;
exports.removeScratchDir = removeScratchDir;
exports.liveScratchDirsForTests = liveScratchDirsForTests;
const crypto = __importStar(require("crypto"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const SCRATCH_ROOT_NAME = 'codeforge-scratch';
/** Scratch directories created by live runs. Only these are exempt from the outside-workspace gate. */
const live = new Set();
function scratchRoot() {
    return path.join(os.tmpdir(), SCRATCH_ROOT_NAME);
}
function isInside(parent, target) {
    const rel = path.relative(path.resolve(parent), path.resolve(target));
    return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}
/** Create and register a fresh scratch directory for one run. */
function createScratchDir() {
    const dir = path.join(scratchRoot(), `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`);
    fs.mkdirSync(dir, { recursive: true });
    live.add(dir);
    return dir;
}
/** True when `absPath` is the scratch directory of a live run, or inside it. */
function isInsideScratch(absPath) {
    if (!absPath)
        return false;
    const target = path.resolve(absPath);
    for (const dir of live) {
        if (path.resolve(dir) === target || isInside(dir, target))
            return true;
    }
    return false;
}
/** Unregister and delete a scratch directory. Deletes only directories this module created. */
function removeScratchDir(dir) {
    if (!dir)
        return;
    const wasLive = live.delete(dir);
    if (!wasLive || !isInside(scratchRoot(), dir))
        return;
    try {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    catch {
        /* best effort: the OS temp dir is cleaned eventually */
    }
}
function liveScratchDirsForTests() {
    return [...live];
}
//# sourceMappingURL=scratchDir.js.map