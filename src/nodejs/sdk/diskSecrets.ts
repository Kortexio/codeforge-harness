/**
 * Disk secret vault for the headless SDK.
 * VS Code SecretStorage is not available here. Keys live in {home}/ai/secrets.json.
 */

import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as path from 'path';
import { homeRoot } from '../storage/paths';

export interface DiskSecretsFile {
	servers?: Record<string, { apiKey?: string }>;
	mcp?: Record<string, { apiKey?: string; env?: Record<string, string>; headers?: Record<string, string> }>;
	embeddingApiKey?: string;
	raw?: Record<string, string>;
}

export function secretsFile(): string {
	return path.join(homeRoot(), 'ai', 'secrets.json');
}

function readFile(): DiskSecretsFile {
	try {
		const raw = JSON.parse(fs.readFileSync(secretsFile(), 'utf8')) as DiskSecretsFile;
		return raw && typeof raw === 'object' ? raw : {};
	} catch {
		return {};
	}
}

async function writeFile(data: DiskSecretsFile): Promise<void> {
	const file = secretsFile();
	await fsp.mkdir(path.dirname(file), { recursive: true });
	const tmp = `${file}.${process.pid}.tmp`;
	await fsp.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
	await fsp.rename(tmp, file);
}

export function readDiskSecrets(): DiskSecretsFile {
	return readFile();
}

export async function writeDiskSecrets(data: DiskSecretsFile): Promise<void> {
	await writeFile(data);
}

export function secretGet(key: string): string | undefined {
	const data = readFile();
	if (data.raw?.[key]) return data.raw[key];
	const server = /^codeforge\.ai\.server\.(.+)\.apiKey$/.exec(key);
	if (server) return data.servers?.[server[1]]?.apiKey;
	const mcpKey = /^codeforge\.ai\.mcp\.(.+)\.(apiKey|env|headers)$/.exec(key);
	if (mcpKey) {
		const entry = data.mcp?.[mcpKey[1]];
		if (!entry) return undefined;
		if (mcpKey[2] === 'apiKey') return entry.apiKey;
		const rec = mcpKey[2] === 'env' ? entry.env : entry.headers;
		return rec ? JSON.stringify(rec) : undefined;
	}
	if (key === 'codeforge.ai.embeddingApiKey') return data.embeddingApiKey;
	return undefined;
}

export async function secretStore(key: string, value: string): Promise<void> {
	const data = readFile();
	data.raw = { ...(data.raw ?? {}), [key]: value };
	const server = /^codeforge\.ai\.server\.(.+)\.apiKey$/.exec(key);
	if (server) {
		data.servers = { ...(data.servers ?? {}), [server[1]]: { apiKey: value } };
	}
	const mcpKey = /^codeforge\.ai\.mcp\.(.+)\.(apiKey|env|headers)$/.exec(key);
	if (mcpKey) {
		const prev = data.mcp?.[mcpKey[1]] ?? {};
		if (mcpKey[2] === 'apiKey') prev.apiKey = value;
		else {
			try {
				const parsed = JSON.parse(value) as Record<string, string>;
				if (mcpKey[2] === 'env') prev.env = parsed;
				else prev.headers = parsed;
			} catch {
				/* keep raw */
			}
		}
		data.mcp = { ...(data.mcp ?? {}), [mcpKey[1]]: prev };
	}
	if (key === 'codeforge.ai.embeddingApiKey') data.embeddingApiKey = value;
	await writeFile(data);
}

export async function secretDelete(key: string): Promise<void> {
	const data = readFile();
	if (data.raw) delete data.raw[key];
	const server = /^codeforge\.ai\.server\.(.+)\.apiKey$/.exec(key);
	if (server && data.servers) delete data.servers[server[1]];
	await writeFile(data);
}

export function serverApiKey(serverId: string): string | undefined {
	return readFile().servers?.[serverId]?.apiKey?.trim() || undefined;
}
