"use strict";
/**
 * Built-in slash commands for the headless chat SDK.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SLASH_COMMANDS = void 0;
exports.listSlashCommands = listSlashCommands;
exports.formatSlashHelp = formatSlashHelp;
exports.parseSlashInput = parseSlashInput;
exports.SLASH_COMMANDS = [
    { name: 'help', description: 'List available slash commands' },
    { name: 'clear', description: 'Start a new chat' },
    { name: 'ask', description: 'Switch to Ask mode (read/search/web)' },
    { name: 'explore', description: 'Switch to Explore mode (find in repo — no edits/shell/oracle)' },
    { name: 'plan', description: 'Switch to Plan mode (explore + wiki plan only)' },
    { name: 'agent', description: 'Switch to Agent mode' },
    { name: 'auto', description: 'Allow all edits + browser + shell this session (Agent mode)' },
    { name: 'permissions', description: 'Cycle Default → Assisted → Allow all' },
    { name: 'instructions', description: 'Generate AGENTS.md for this workspace' },
    { name: 'cards', description: 'Implement docs/C*.md cards one by one (optional: C01-C05)' },
    { name: 'plan-run', description: 'Plan the request in steps and run each step with a clean context' },
    { name: 'review', description: 'Find bugs: build/test signals, per-file review, BUGS.md' },
    { name: 'goal', description: 'Set or show the session goal until it is done' },
    { name: 'worker', description: 'Hand this session to the local worker so it continues with the IDE closed' },
    { name: 'projects', description: 'Propose coordinator threads; confirm with /projects confirm <id>' },
    { name: 'loop', description: 'Repeat a prompt on an interval (e.g. /loop 5m run tests). /loop stop ends it' },
    { name: 'rename-chat', description: 'Rename this chat session' },
    { name: 'shell', description: 'Run the rest of the line as a literal shell command' },
    { name: 'onboard', description: 'Short interview: model, folder, first request' },
    { name: 'review-bugbot', description: 'Review the diff for bugs with the bugbot subagent' },
    { name: 'review-security', description: 'Review the diff for security issues with the security-review subagent' },
];
function listSlashCommands() {
    return [...exports.SLASH_COMMANDS];
}
function formatSlashHelp() {
    return listSlashCommands()
        .map(c => `/${c.name} — ${c.description}`)
        .join('\n');
}
function parseSlashInput(text) {
    const trimmed = text.trim();
    if (!trimmed.startsWith('/'))
        return null;
    const match = /^\/([a-zA-Z0-9_-]+)(?:\s+(.*))?$/s.exec(trimmed);
    if (!match)
        return null;
    return { command: match[1].toLowerCase(), args: (match[2] ?? '').trim() };
}
//# sourceMappingURL=slashCommands.js.map