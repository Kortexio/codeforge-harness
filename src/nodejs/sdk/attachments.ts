/**
 * SDK attachments — files, images, and URLs for a chat turn. No vscode.
 */

import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';

export type AttachmentKind = 'text' | 'image' | 'uri';

export interface PendingAttachment {
	id: string;
	kind: AttachmentKind;
	label: string;
	path?: string;
	text?: string;
	dataUrl?: string;
	mime?: string;
	url?: string;
	onDisk?: boolean;
	directory?: boolean;
}

export interface AttachmentChip {
	label: string;
	path?: string;
	kind: AttachmentKind;
}

const MAX_TEXT_CHARS = 12_000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const TEXT_EXT = new Set([
	'.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.md', '.txt', '.css', '.scss',
	'.html', '.htm', '.xml', '.yml', '.yaml', '.toml', '.ini', '.cfg', '.py', '.rs', '.go',
	'.java', '.kt', '.cs', '.fs', '.cpp', '.c', '.h', '.hpp', '.sql', '.sh', '.ps1',
]);

function sniffImageMime(buf: Buffer): string | undefined {
	if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
	if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
	if (buf[0] === 0x47 && buf[1] === 0x49) return 'image/gif';
	if (buf[0] === 0x52 && buf[1] === 0x49) return 'image/webp';
	return undefined;
}

export function attachmentFromPath(workspace: string, inputPath: string): PendingAttachment {
	const abs = path.isAbsolute(inputPath) ? inputPath : path.join(workspace, inputPath);
	const rel = path.relative(workspace, abs).replace(/\\/g, '/');
	const label = rel && !rel.startsWith('..') ? rel : path.basename(abs);
	if (!fs.existsSync(abs)) {
		throw new Error(`NotRun: attachment not found: ${inputPath}`);
	}
	const st = fs.statSync(abs);
	if (st.isDirectory()) {
		return { id: randomUUID(), kind: 'uri', label, path: label, onDisk: true, directory: true };
	}
	const buf = fs.readFileSync(abs);
	const mime = sniffImageMime(buf);
	if (mime) {
		if (buf.length > MAX_IMAGE_BYTES) {
			throw new Error(`NotRun: image attachment exceeds ${MAX_IMAGE_BYTES} bytes: ${label}`);
		}
		return {
			id: randomUUID(),
			kind: 'image',
			label,
			path: label,
			mime,
			dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
			onDisk: true,
		};
	}
	const ext = path.extname(abs).toLowerCase();
	if (TEXT_EXT.has(ext) || !buf.includes(0)) {
		return {
			id: randomUUID(),
			kind: 'text',
			label,
			path: label,
			text: buf.toString('utf8').slice(0, MAX_TEXT_CHARS),
			onDisk: true,
		};
	}
	return {
		id: randomUUID(),
		kind: 'uri',
		label,
		path: label,
		text: `(binary attachment, ${buf.length} bytes)`,
		onDisk: true,
	};
}

export function attachmentFromHttpUrl(url: string): PendingAttachment {
	const trimmed = url.trim();
	return { id: randomUUID(), kind: 'uri', label: trimmed, url: trimmed };
}

export function buildAttachmentPayload(attachments: PendingAttachment[]): {
	textBlock: string;
	images: Array<{ mime: string; dataUrl: string; label: string }>;
	chips: AttachmentChip[];
} {
	const parts: string[] = [];
	const images: Array<{ mime: string; dataUrl: string; label: string }> = [];
	for (const a of attachments) {
		if (a.onDisk && a.path && a.kind !== 'image') {
			if (a.directory) {
				parts.push(`### Attached folder: ${a.path}\nNot inlined. Call list on this path before relying on its contents.`);
			} else if (a.kind === 'text') {
				parts.push(`### Attached file: ${a.path}\nNot inlined. Call read on this path before relying on its contents.`);
			} else {
				parts.push(`### Attached file: ${a.path}\n${a.text ?? 'Not inlined.'}`);
			}
		} else if (a.kind === 'image' && a.dataUrl) {
			images.push({ mime: a.mime || 'image/png', dataUrl: a.dataUrl, label: a.label });
			parts.push(`### Attached image: ${a.label}\n(Image attached for visual analysis.)`);
		} else if (a.kind === 'uri' && a.url && !a.text) {
			parts.push(`### Attached link: ${a.url}\n${a.url}`);
		} else if (a.kind === 'text' || a.text) {
			parts.push(`### Attached: ${a.label}\n\`\`\`\n${a.text ?? ''}\n\`\`\``);
		} else if (a.url) {
			parts.push(`### Attached link: ${a.url}\n${a.url}`);
		}
	}
	return {
		textBlock: parts.join('\n\n'),
		images,
		chips: attachments.map(a => ({ label: a.label, ...(a.onDisk && a.path ? { path: a.path } : {}), kind: a.kind })),
	};
}

export function composeUserTurn(
	task: string,
	attachments: PendingAttachment[]
): {
	bubble: string;
	llmContent: string;
	agentTask: string;
	images: Array<{ mime: string; dataUrl: string; label: string }>;
	chips: AttachmentChip[];
} {
	if (!attachments.length) return { bubble: task, llmContent: task, agentTask: task, images: [], chips: [] };
	const payload = buildAttachmentPayload(attachments);
	const agentTask = payload.textBlock ? `${task}\n\n${payload.textBlock}` : task;
	const llmContent = payload.images.length
		? `${agentTask}\n\n(Attached images: ${payload.images.map(i => i.label || 'image').join(', ')})`
		: agentTask;
	return { bubble: task, llmContent, agentTask, images: payload.images, chips: payload.chips };
}
