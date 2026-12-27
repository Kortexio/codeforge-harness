"use strict";
/**
 * Hash of lines an agent write added, and a report that scores later git commits.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.lineHash = lineHash;
exports.addedLines = addedLines;
exports.recordAddedLines = recordAddedLines;
exports.scoreRecentCommits = scoreRecentCommits;
const crypto_1 = require("crypto");
const child_process_1 = require("child_process");
const util_1 = require("util");
const stateDb_1 = require("../storage/stateDb");
const exec = (0, util_1.promisify)(child_process_1.execFile);
function lineHash(line) {
    return (0, crypto_1.createHash)('sha256').update(line.trim()).digest('hex');
}
/** Lines present in `after` that were not already in `before` (trimmed). */
function addedLines(before, after) {
    const counts = new Map();
    for (const line of before.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
    }
    const added = [];
    for (const line of after.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        const left = counts.get(trimmed) ?? 0;
        if (left > 0)
            counts.set(trimmed, left - 1);
        else
            added.push(trimmed);
    }
    return added;
}
function recordAddedLines(before, after, filePath, sessionId, model) {
    for (const line of addedLines(before, after)) {
        (0, stateDb_1.recordAiLine)(lineHash(line), filePath, sessionId, model);
    }
}
async function scoreRecentCommits(repo, count = 20) {
    const log = await exec('git', ['log', '-n', String(Math.max(1, count)), '--pretty=%H'], { cwd: repo });
    const shas = log.stdout.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const scored = [];
    for (const sha of shas) {
        const show = await exec('git', ['show', '--unified=0', '--format=', sha], { cwd: repo });
        const added = show.stdout
            .split(/\r?\n/)
            .filter(line => line.startsWith('+') && !line.startsWith('+++'))
            .map(line => line.slice(1).trim())
            .filter(Boolean);
        let aiLines = 0;
        for (const line of added) {
            if ((0, stateDb_1.hasAiLine)(lineHash(line)))
                aiLines++;
        }
        const row = {
            sha,
            linesAdded: added.length,
            aiLines,
            humanLines: added.length - aiLines,
            pct: added.length ? Math.round((aiLines / added.length) * 100) : 0,
        };
        (0, stateDb_1.saveScoredCommit)(row);
        scored.push(row);
    }
    return scored;
}
//# sourceMappingURL=attribution.js.map