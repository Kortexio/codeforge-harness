"use strict";
/**
 * Resolve @mentions in a chat turn. Instruction-only mentions do not become attachments.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseMentions = parseMentions;
exports.mentionIsInstructionOnly = mentionIsInstructionOnly;
const MENTION = /(?:^|\s)@(codebase|web|note|file)(?::([^\s]+))?/gi;
function parseMentions(text) {
    const out = [];
    for (const match of text.matchAll(MENTION)) {
        const kind = match[1].toLowerCase();
        const arg = (match[2] ?? '').trim();
        if (kind === 'codebase') {
            out.push({ kind, text: match[0].trim(), instruction: 'Search the workspace with retrieve/search before answering.' });
        }
        else if (kind === 'web') {
            out.push({ kind, text: match[0].trim(), instruction: 'Use web_search and web_fetch for evidence outside the repo.' });
        }
        else if (kind === 'note') {
            out.push({
                kind,
                text: match[0].trim(),
                instruction: arg
                    ? `Include workspace note "${arg}" in context for this turn.`
                    : 'Include workspace notes from .CodeForge/memory/notepad.json when they apply.',
            });
        }
        else if (kind === 'file' && arg) {
            out.push({ kind, text: match[0].trim(), instruction: `Read ${arg} with the read tool before relying on it.` });
        }
    }
    return out;
}
function mentionIsInstructionOnly(kind) {
    return kind === 'codebase' || kind === 'web' || kind === 'note';
}
//# sourceMappingURL=mentions.js.map