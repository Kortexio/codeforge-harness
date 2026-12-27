"use strict";
/**
 * Detect, generate, and load workspace AGENTS.md for the system prompt.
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
exports.agentsMdUri = agentsMdUri;
exports.agentsMdExists = agentsMdExists;
exports.excerptAgentsMd = excerptAgentsMd;
exports.readAgentsMd = readAgentsMd;
exports.loadAgentsMdForPrompt = loadAgentsMdForPrompt;
exports.generateAgentsMd = generateAgentsMd;
const vscode = __importStar(require("vscode"));
const agentPrefs_1 = require("../settings/agentPrefs");
const governanceStore_1 = require("../governance/governanceStore");
const AGENTS_FILE = 'AGENTS.md';
const MAX_INJECT_CHARS = 1_800;
const VERIFY_LINE = /\b(npm run (?:verify|test:unit|build:extensions)|npm test|dotnet test|pytest|cargo test|go test|set_verify_command|oracle\.json)\b/i;
const SKIP_HEADING = /^(stack|key directories|conventions|do|don't|project overview)\b/i;
function agentsMdUri() {
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder)
        return Promise.resolve(undefined);
    return Promise.resolve(vscode.Uri.joinPath(folder.uri, AGENTS_FILE));
}
async function agentsMdExists() {
    const uri = await agentsMdUri();
    if (!uri)
        return false;
    try {
        await vscode.workspace.fs.stat(uri);
        return true;
    }
    catch {
        return false;
    }
}
/** Short excerpt: verify commands and facts the tree does not show. */
function excerptAgentsMd(text) {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const kept = [];
    let skipping = false;
    let inFence = false;
    for (const line of lines) {
        if (/^```/.test(line)) {
            inFence = !inFence;
            if (!skipping)
                kept.push(line);
            continue;
        }
        const heading = /^##\s+(.+)$/.exec(line);
        if (heading) {
            skipping = SKIP_HEADING.test(heading[1].trim());
            if (!skipping)
                kept.push(line);
            continue;
        }
        if (skipping && !inFence)
            continue;
        if (/\b(IMPORTANT|MUST)\b/.test(line))
            continue;
        if (inFence || VERIFY_LINE.test(line) || /^(?:[-*]|\d+\.)\s+/.test(line) || line.trim() === '') {
            kept.push(line);
        }
    }
    const excerpt = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!excerpt)
        return '';
    return excerpt.length > MAX_INJECT_CHARS ? excerpt.slice(0, MAX_INJECT_CHARS) + '\n…' : excerpt;
}
async function readAgentsMd() {
    const uri = await agentsMdUri();
    if (!uri)
        return undefined;
    try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const text = Buffer.from(bytes).toString('utf8').trim();
        if (!text)
            return undefined;
        const excerpt = excerptAgentsMd(text);
        return excerpt || undefined;
    }
    catch {
        return undefined;
    }
}
async function loadAgentsMdForPrompt() {
    const text = await readAgentsMd();
    if (!text)
        return '';
    return `## Project instructions (AGENTS.md)\n${text}`;
}
async function gatherProjectSignals(bridge) {
    const root = bridge.getWorkspaceRoot();
    const parts = [`Workspace: ${root ?? '(none)'}`];
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder)
        return parts.join('\n');
    const tryRead = async (rel, max = 4000) => {
        try {
            const uri = vscode.Uri.joinPath(folder.uri, rel);
            const bytes = await vscode.workspace.fs.readFile(uri);
            return Buffer.from(bytes).toString('utf8').slice(0, max);
        }
        catch {
            return undefined;
        }
    };
    const readme = (await tryRead('README.md')) || (await tryRead('readme.md'));
    if (readme)
        parts.push(`### README.md\n\`\`\`\n${readme}\n\`\`\``);
    const pkg = await tryRead('package.json', 2500);
    if (pkg)
        parts.push(`### package.json\n\`\`\`json\n${pkg}\n\`\`\``);
    const list = await bridge.execute({
        id: 'agents-list',
        name: 'list',
        arguments: { path: '.', recursive: false },
    });
    if (list.success && list.output) {
        parts.push(`### Top-level listing\n\`\`\`\n${list.output.slice(0, 3000)}\n\`\`\``);
    }
    return parts.join('\n\n');
}
async function generateAgentsMd(opts) {
    const uri = await agentsMdUri();
    if (!uri) {
        throw new Error('Open a folder before generating AGENTS.md');
    }
    const exists = await agentsMdExists();
    if (exists) {
        const choice = await vscode.window.showWarningMessage('AGENTS.md already exists. Overwrite?', { modal: true }, 'Overwrite', 'Cancel');
        if (choice !== 'Overwrite') {
            const current = (await readAgentsMd()) || '';
            return { path: AGENTS_FILE, created: false, content: current };
        }
    }
    const signals = await gatherProjectSignals(opts.bridge);
    const { server, model } = opts.store.getActiveSelection();
    const provider = server?.kind ?? (0, agentPrefs_1.readAiPref)('provider', 'openai');
    const apiKey = server?.apiKey ?? (0, agentPrefs_1.readAiPref)('apiKey', '');
    const activeModel = model || (0, agentPrefs_1.readAiPref)('model', '');
    const baseUrl = server?.baseUrl ||
        (0, agentPrefs_1.readAiPref)('baseUrl', '') ||
        (provider === 'ollama' ? 'http://localhost:11434/v1' : 'https://api.openai.com/v1');
    const system = 'You write AGENTS.md files for coding agents. Output ONLY markdown (no fences). ' +
        'Include: project overview, stack, how to build/test/run, key directories, conventions, ' +
        'and do/dont rules for an AI coding agent. Keep it under 250 lines.';
    const user = `Generate AGENTS.md for this workspace.\n\n${signals}`;
    let content;
    if (!apiKey && provider !== 'ollama' && provider !== 'lmstudio' && provider !== 'vllm') {
        content = fallbackAgentsMd(signals);
    }
    else if (provider === 'anthropic') {
        content = await callAnthropic(apiKey, activeModel, system, user, opts.abortSignal);
    }
    else {
        content = await callOpenAiCompat(baseUrl, apiKey, provider === 'ollama' ? activeModel || 'llama3.2' : activeModel, system, user, opts.abortSignal);
    }
    content = content.trim().replace(/^```(?:markdown)?\n?/i, '').replace(/\n?```$/i, '').trim();
    if (!content.startsWith('#')) {
        content = `# Agent instructions\n\n${content}`;
    }
    await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf8'));
    try {
        const gov = (0, governanceStore_1.getGovernanceStore)();
        const summary = content.slice(0, 2500);
        await gov.upsert({
            id: 'rule.project-agents-md',
            kind: 'rule',
            title: 'Project instructions (AGENTS.md)',
            description: 'Mirrors workspace AGENTS.md for the agent prompt',
            content: summary,
            enabled: true,
            builtin: false,
            updatedAt: new Date().toISOString(),
        });
    }
    catch {
        /* governance optional */
    }
    return { path: AGENTS_FILE, created: true, content };
}
function fallbackAgentsMd(signals) {
    return [
        '# Agent instructions',
        '',
        '## Overview',
        'Project instructions were generated without an API key. Expand this file with stack, build, and conventions.',
        '',
        '## Workspace snapshot',
        signals.slice(0, 4000),
        '',
        '## Rules for the agent',
        '- Prefer relative paths from the workspace root.',
        '- Ask before destructive shell commands.',
        '- Make small, focused edits; verify with build/test when available.',
    ].join('\n');
}
async function callOpenAiCompat(baseUrl, apiKey, model, system, user, signal) {
    const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        signal,
        body: JSON.stringify({
            model,
            messages: [
                { role: 'system', content: system },
                { role: 'user', content: user },
            ],
            temperature: 0.2,
            max_tokens: 4096,
            stream: false,
        }),
    });
    if (!res.ok)
        throw new Error(`LLM error ${res.status}: ${await res.text()}`);
    const data = (await res.json());
    return data.choices?.[0]?.message?.content ?? fallbackAgentsMd(user);
}
async function callAnthropic(apiKey, model, system, user, signal) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
        },
        signal,
        body: JSON.stringify({
            model: model.includes('claude') ? model : 'claude-3-5-sonnet-20241022',
            max_tokens: 4096,
            system,
            messages: [{ role: 'user', content: user }],
        }),
    });
    if (!res.ok)
        throw new Error(`Anthropic error ${res.status}: ${await res.text()}`);
    const data = (await res.json());
    return data.content?.find(c => c.type === 'text')?.text ?? fallbackAgentsMd(user);
}
//# sourceMappingURL=projectInstructions.js.map