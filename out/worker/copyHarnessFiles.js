"use strict";
/**
 * checks.lock and oracle.json live under .CodeForge/, which git ignores.
 * A worktree or a fresh clone does not receive them unless they are copied.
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
exports.copyHarnessFiles = copyHarnessFiles;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const HARNESS_FILES = ['.CodeForge/oracle.json', '.CodeForge/loop/checks.lock'];
function copyHarnessFiles(sourceRoot, targetRoot) {
    const copied = [];
    for (const rel of HARNESS_FILES) {
        const from = path.join(sourceRoot, rel);
        if (!fs.existsSync(from))
            continue;
        const to = path.join(targetRoot, rel);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(from, to);
        copied.push(rel);
    }
    return copied;
}
//# sourceMappingURL=copyHarnessFiles.js.map