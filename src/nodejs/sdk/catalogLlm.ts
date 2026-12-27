import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { HarnessLlm } from './runAgent';
import { serverApiKey } from './diskSecrets';

export interface CatalogLlm extends HarnessLlm {
	serverName?: string;
}

interface SettingsServer {
	id?: string;
	name?: string;
	kind?: string;
	baseUrl?: string;
	apiKey?: string;
	models?: string[];
	numCtx?: number;
	forceJson?: boolean;
	enabled?: boolean;
	sampling?: HarnessLlm['sampling'];
}

interface SettingsFile {
	servers?: SettingsServer[];
	activeServerId?: string;
	activeModel?: string;
}

function catalogDir(): string {
	return path.join(os.homedir(), '.CodeForge', 'ai');
}

export function loadCatalogLlm(opts: { serverId?: string; model?: string } = {}): CatalogLlm {
	const settingsFile = path.join(catalogDir(), 'settings.json');
	if (!fs.existsSync(settingsFile)) {
		throw new Error(`NotRun: settings file missing: ${settingsFile}`);
	}
	const state = JSON.parse(fs.readFileSync(settingsFile, 'utf8')) as SettingsFile;
	const serverId = opts.serverId?.trim() || state.activeServerId;
	const server = (state.servers || []).find(s => s.id === serverId && s.enabled !== false);
	if (!server?.baseUrl?.trim()) {
		throw new Error(`NotRun: no usable active server (id=${serverId || 'none'})`);
	}
	const model =
		opts.model?.trim() ||
		(state.activeServerId === server.id ? state.activeModel : undefined) ||
		server.models?.[0];
	if (!model?.trim()) {
		throw new Error(`NotRun: no model selected on server ${server.name || server.id}`);
	}
	return {
		provider: server.kind || 'openai',
		apiKey: server.apiKey || serverApiKey(server.id || '') || process.env.CODEFORGE_API_KEY || '',
		baseUrl: server.baseUrl.replace(/\/$/, ''),
		model,
		numCtx: server.numCtx && server.numCtx > 0 ? server.numCtx : 32768,
		forceJson: server.forceJson === true,
		serverId: server.id,
		serverName: server.name,
		sampling: server.sampling,
	};
}

/** Same weak/strong switch the CodeForge chat uses (`codeforge.ai.weakModelMode`). */
export function catalogWeakProfile(): boolean {
	const prefsFile = path.join(catalogDir(), 'prefs.json');
	if (!fs.existsSync(prefsFile)) return false;
	const prefs = JSON.parse(fs.readFileSync(prefsFile, 'utf8')) as Record<string, unknown>;
	const mode = String(prefs['codeforge.ai.weakModelMode'] ?? 'off');
	return mode === 'on' || mode === 'force';
}

export function catalogRunLimits(): { maxSteps: number; hardCap: number } {
	const prefsFile = path.join(catalogDir(), 'prefs.json');
	if (!fs.existsSync(prefsFile)) return { maxSteps: 200, hardCap: 500 };
	const prefs = JSON.parse(fs.readFileSync(prefsFile, 'utf8')) as Record<string, unknown>;
	const maxSteps = Number(prefs['codeforge.ai.agentCheckpointSteps']);
	const hardCap = Number(prefs['codeforge.ai.agentHardCap']);
	return {
		maxSteps: Number.isFinite(maxSteps) && maxSteps > 0 ? Math.floor(maxSteps) : 200,
		hardCap: Number.isFinite(hardCap) && hardCap > 0 ? Math.floor(hardCap) : 500,
	};
}
