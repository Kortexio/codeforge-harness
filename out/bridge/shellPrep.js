"use strict";
/**
 * Normalize Windows shell commands (cd X && rest) before sandbox execution.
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
exports.isPathInsideWorkspace = isPathInsideWorkspace;
exports.inspectFlagRefusal = inspectFlagRefusal;
exports.prepareWindowsCommand = prepareWindowsCommand;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
function isPathInsideWorkspace(workspaceRoot, absPath) {
    const root = path.resolve(workspaceRoot);
    const target = path.resolve(absPath);
    const rel = path.relative(root, target);
    if (!rel || rel === '')
        return true;
    return !rel.startsWith('..') && !path.isAbsolute(rel);
}
/**
 * Prefer running under the right cwd instead of `cd path && …`.
 * Keeps && for cmd.exe chaining on Windows.
 */
/** Agent shell has no attached debugger; these flags wait until the timeout. */
function inspectFlagRefusal(command) {
    if (!/(?:^|[\s"'=])--inspect(?:-brk)?(?:=|\s|$)/i.test(command))
        return null;
    return 'Not run: --inspect and --inspect-brk pause until a debugger attaches. The agent shell has no debugger. Drop the flag and run the command again.';
}
function prepareWindowsCommand(command, workspaceRoot) {
    const blocked = inspectFlagRefusal(command);
    if (blocked)
        return { notRun: true, message: blocked };
    const pipeStripped = command
        .replace(/\s*\|\s*(tail|head|grep)\b[^|&;]*/gi, '')
        .trim();
    const pipeNote = pipeStripped !== command.trim()
        ? 'Removed Unix pipe (tail/head/grep) — shell is cmd.exe.'
        : undefined;
    const trimmed = pipeStripped;
    const cdMatch = /^(?:cd(?:\s+\/d)?)\s+("([^"]+)"|([^\s&;]+))\s*(?:&&|;)\s*([\s\S]+)$/i.exec(trimmed);
    if (cdMatch) {
        const target = (cdMatch[2] || cdMatch[3] || '').trim();
        const rest = (cdMatch[4] || '').trim();
        if (target && rest) {
            const abs = path.isAbsolute(target) ? target : path.resolve(workspaceRoot, target);
            if (!fs.existsSync(abs) || !isPathInsideWorkspace(workspaceRoot, abs)) {
                return {
                    notRun: true,
                    message: `Not run: directory ${target} does not exist`,
                };
            }
            return {
                command: rest,
                cwd: abs,
                display: rest,
                note: [pipeNote, `normalized: cwd → ${abs}`].filter(Boolean).join(' | '),
            };
        }
    }
    return {
        command: trimmed,
        cwd: workspaceRoot,
        display: trimmed,
        note: pipeNote,
    };
}
//# sourceMappingURL=shellPrep.js.map