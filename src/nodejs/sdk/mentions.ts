/**
 * Resolve @mentions in a chat turn. Instruction-only mentions do not become attachments.
 */

export type MentionKind = 'codebase' | 'web' | 'note' | 'file';

export interface ResolvedMention {
	kind: MentionKind;
	text: string;
	instruction?: string;
}

const MENTION = /(?:^|\s)@(codebase|web|note|file)(?::([^\s]+))?/gi;

export function parseMentions(text: string): ResolvedMention[] {
	const out: ResolvedMention[] = [];
	for (const match of text.matchAll(MENTION)) {
		const kind = match[1].toLowerCase() as MentionKind;
		const arg = (match[2] ?? '').trim();
		if (kind === 'codebase') {
			out.push({ kind, text: match[0].trim(), instruction: 'Search the workspace with retrieve/search before answering.' });
		} else if (kind === 'web') {
			out.push({ kind, text: match[0].trim(), instruction: 'Use web_search and web_fetch for evidence outside the repo.' });
		} else if (kind === 'note') {
			out.push({
				kind,
				text: match[0].trim(),
				instruction: arg
					? `Include workspace note "${arg}" in context for this turn.`
					: 'Include workspace notes from .CodeForge/memory/notepad.json when they apply.',
			});
		} else if (kind === 'file' && arg) {
			out.push({ kind, text: match[0].trim(), instruction: `Read ${arg} with the read tool before relying on it.` });
		}
	}
	return out;
}

export function mentionIsInstructionOnly(kind: MentionKind): boolean {
	return kind === 'codebase' || kind === 'web' || kind === 'note';
}
