"use strict";
/**
 * Structural mutation gates. Path and file-diff only — not user-text intent.
 *
 * - During the spec edge-case check, no test-dir changes and no new workspace files.
 * - A test file that was on disk when the turn started is the spec: not deleted or renamed.
 * - An edit/write of a test file that already existed must keep every assertion line
 *   (adding tests is fine; so is following a rename the turn made in the source).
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
exports.existedBeforeTurn = existedBeforeTurn;
exports.existingTestMutationRefusal = existingTestMutationRefusal;
exports.specCheckMutationRefusal = specCheckMutationRefusal;
exports.applyEditPreview = applyEditPreview;
exports.removedIdentifiers = removedIdentifiers;
exports.missingAssertions = missingAssertions;
exports.listExistingTestPaths = listExistingTestPaths;
exports.missingTestPaths = missingTestPaths;
exports.shellRemovedTestsRefusal = shellRemovedTestsRefusal;
exports.assertionEditRefusal = assertionEditRefusal;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const guardrailEngine_1 = require("../governance/guardrailEngine");
const WALK_SKIP = new Set(['node_modules', '.git', 'bin', 'obj', 'dist', 'out', 'coverage', '.codeforge']);
const MUTATING = new Set(['write', 'edit', 'delete', 'rename', 'apply_patch']);
/** True when `rel` is on disk under `root` and was last modified before `turnStartMs`. */
function existedBeforeTurn(root, rel, turnStartMs) {
    if (!root || !rel)
        return false;
    try {
        return fs.statSync(path.resolve(root, rel)).mtimeMs < turnStartMs;
    }
    catch {
        return false;
    }
}
function existingTestMutationRefusal(input) {
    if (!input.enabled || (input.tool !== 'delete' && input.tool !== 'rename'))
        return undefined;
    if (!input.isTestPath || !input.existedAtTurnStart)
        return undefined;
    return [
        `Not applied: ${input.path} is a test file that existed before this turn, and its tests are part of the spec.`,
        'Keep the file. Fix the source so its tests pass; you may add tests to it or follow a rename you made in the source.',
    ].join(' ');
}
function specCheckMutationRefusal(input) {
    if (!input.active || !MUTATING.has(input.tool))
        return undefined;
    if (input.inScratch)
        return undefined;
    if (input.isTestPath) {
        return [
            'Not applied: the spec edge-case check does not create, edit, or delete files under a test directory.',
            'Run the existing test suite.',
            'A one-off check script goes outside the workspace (the OS temp dir) and is deleted before finishing.',
            'If a boundary fails, edit the source file that already changed.',
        ].join(' ');
    }
    if ((input.tool === 'write' || input.tool === 'apply_patch') && !input.fileExists) {
        return [
            'Not written: during the spec edge-case check, do not add files inside the workspace.',
            'Put a one-off script in the OS temp dir and delete it before finishing.',
            'If a boundary fails, edit the source file that already changed.',
        ].join(' ');
    }
    if (input.tool === 'delete') {
        return 'Not deleted: during the spec edge-case check, do not delete workspace files. Delete only a temp script outside the workspace.';
    }
    return undefined;
}
/** Preview of an edit. Undefined when old_string is not in the file (the edit tool reports that). */
function applyEditPreview(before, oldString, newString, replaceAll) {
    if (!oldString || !before.includes(oldString))
        return undefined;
    return replaceAll ? before.split(oldString).join(newString) : before.replace(oldString, newString);
}
/**
 * Assertion calls across test frameworks: assert*(…)/assert.x/Assert.X, assert!/assert_eq!,
 * expect(…), `assert x == y`, t.Error/t.Fatal, should/must chains.
 */
function isAssertionLine(trimmed) {
    if (!trimmed || /^(\/\/|#(?!\[)|\*|<!--|--|;)/.test(trimmed))
        return false;
    return (/\bassert\w*!?\s*[(.]/i.test(trimmed) ||
        /^assert\s+\S/.test(trimmed) ||
        /\bexpect\s*\(/.test(trimmed) ||
        /\bt\.(?:Error|Errorf|Fatal|Fatalf)\s*\(/.test(trimmed) ||
        /\.\s*(?:should|must)\w*\b/i.test(trimmed));
}
/**
 * Identifiers that were in a changed non-test file before this turn and are gone from it now
 * (renamed or removed). Plain tokens, so it works for any language.
 */
function removedIdentifiers(changed, isTestPath) {
    const tokens = (text) => new Set(text.match(/[A-Za-z_$][\w$]{2,}/g) ?? []);
    const out = new Set();
    for (const c of changed) {
        if (isTestPath(c.path))
            continue;
        const now = tokens(c.after);
        for (const t of tokens(c.before))
            if (!now.has(t))
                out.add(t);
    }
    return [...out];
}
function assertionCounts(text) {
    const counts = new Map();
    for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!isAssertionLine(trimmed))
            continue;
        counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
    }
    return counts;
}
function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
/**
 * Assertion lines present in `before` that are missing or altered in `after`.
 * A line rewritten only by replacing names in `renamed` (removed from the source this turn)
 * with other identifiers counts as kept.
 */
function missingAssertions(before, after, renamed = []) {
    const prior = assertionCounts(before);
    const next = assertionCounts(after);
    const missing = [];
    for (const [line, count] of prior) {
        const gone = count - (next.get(line) ?? 0);
        for (let i = 0; i < gone; i++)
            missing.push(line);
    }
    if (!missing.length || !renamed.length)
        return missing;
    const added = [];
    for (const [line, count] of next) {
        const extra = count - (prior.get(line) ?? 0);
        for (let i = 0; i < extra; i++)
            added.push(line);
    }
    const namePattern = new RegExp(`(?<![\\w$])(?:${renamed.map(escapeRegExp).join('|')})(?![\\w$])`, 'g');
    return missing.filter(line => {
        if (!namePattern.test(line))
            return true;
        namePattern.lastIndex = 0;
        const shape = new RegExp(`^${line
            .split(namePattern)
            .map(escapeRegExp)
            .join('[A-Za-z_$][\\w$]*')}$`);
        const i = added.findIndex(a => shape.test(a));
        if (i < 0)
            return true;
        added.splice(i, 1);
        return false;
    });
}
/**
 * Test files on disk under `root`, relative, `/` separators. Skips dependency and build dirs.
 * Used as a snapshot before shell: any path that is gone afterwards was removed by the command.
 */
function listExistingTestPaths(root, maxDepth = 6) {
    if (!root)
        return [];
    const out = [];
    const walk = (dir, rel, depth) => {
        if (depth > maxDepth)
            return;
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const entry of entries) {
            const childRel = rel ? `${rel}/${entry.name}` : entry.name;
            if (entry.isDirectory()) {
                if (WALK_SKIP.has(entry.name.toLowerCase()))
                    continue;
                walk(path.join(dir, entry.name), childRel, depth + 1);
                continue;
            }
            if (!entry.isFile())
                continue;
            if ((0, guardrailEngine_1.isTestFilePath)(childRel) || (0, guardrailEngine_1.isTestFilePath)(`/${childRel}`))
                out.push(childRel);
        }
    };
    try {
        if (!fs.statSync(root).isDirectory())
            return [];
    }
    catch {
        return [];
    }
    walk(root, '', 0);
    return out.sort();
}
/** Paths from a pre-shell snapshot that are no longer files. */
function missingTestPaths(root, before) {
    if (!root || !before.length)
        return [];
    return before.filter(rel => {
        try {
            return !fs.statSync(path.resolve(root, rel)).isFile();
        }
        catch {
            return true;
        }
    });
}
function shellRemovedTestsRefusal(paths) {
    const shown = paths.slice(0, 8).map(p => `  ${p}`).join('\n');
    const more = paths.length > 8 ? `\n  …${paths.length - 8} more` : '';
    return [
        'Not applied: this shell removed test files that were on disk:',
        shown + more,
        'Keep them. Fix the source so the tests pass. To remove a test this turn created, use the delete tool, not shell.',
    ].join('\n');
}
function assertionEditRefusal(path, missing) {
    if (!missing.length)
        return undefined;
    const shown = missing.slice(0, 4).map(l => `  ${l}`).join('\n');
    const more = missing.length > 4 ? `\n  …${missing.length - 4} more` : '';
    return [
        `Not applied: ${path} already existed, and an assertion changed or disappeared:`,
        shown + more,
        'Existing assertions stay. Fix the source so they pass, or add a new test. Do not change assertions to make the suite pass.',
    ].join('\n');
}
//# sourceMappingURL=mutationGuard.js.map