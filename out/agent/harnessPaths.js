"use strict";
/**
 * Workspace paths the harness writes for itself. Search and the code index
 * must not treat them as project source. Skills, rules and hooks stay visible.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.WORKSPACE_SEARCH_EXCLUDE = void 0;
exports.normalizeFsPath = normalizeFsPath;
exports.isHarnessPrivatePath = isHarnessPrivatePath;
exports.isUnderCodeForgeDir = isUnderCodeForgeDir;
exports.shouldIndexFileEvent = shouldIndexFileEvent;
const PRIVATE_SEGMENTS = [
    '/.CodeForge/memory/',
    '/.CodeForge/tool-output/',
    '/.CodeForge/plans/archive/',
];
function normalizeFsPath(filePath) {
    return filePath.replace(/\\/g, '/');
}
/** True for harness artifacts that must not show up in code search. */
function isHarnessPrivatePath(filePath) {
    const p = normalizeFsPath(filePath);
    const padded = p.endsWith('/') ? p : `${p}/`;
    return PRIVATE_SEGMENTS.some(seg => padded.includes(seg) || p.endsWith(seg.slice(0, -1)));
}
/** True for anything under a workspace `.CodeForge` directory. */
function isUnderCodeForgeDir(filePath) {
    const p = normalizeFsPath(filePath);
    return p.includes('/.CodeForge/') || p.endsWith('/.CodeForge');
}
/** Index watcher skips harness files. Source outside `.CodeForge/` still refreshes. */
function shouldIndexFileEvent(fsPath) {
    return !isUnderCodeForgeDir(fsPath);
}
/**
 * Glob passed to the editor search. Brace groups cover the usual build
 * dirs; `.CodeForge` private trees are also dropped in the result filter
 * because a single glob cannot express every nested folder reliably.
 */
exports.WORKSPACE_SEARCH_EXCLUDE = '**/{node_modules,.git,bin,obj,dist,out,.vs}/**';
//# sourceMappingURL=harnessPaths.js.map