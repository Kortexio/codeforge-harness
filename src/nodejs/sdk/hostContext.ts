import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type * as vscode from 'vscode';
import { homeRoot } from '../storage/paths';
import { secretDelete, secretGet, secretStore } from './diskSecrets';

/** Repo / package root. Works from `out/sdk` and from ts-jest under `src/nodejs/sdk`. */
export function packageRoot(): string {
	let dir = __dirname;
	for (let i = 0; i < 8; i++) {
		if (fs.existsSync(path.join(dir, 'package.json')) && fs.existsSync(path.join(dir, 'bin', 'cli.mjs'))) {
			return dir;
		}
		const parent = path.dirname(dir);
		if (parent === dir) break;
		dir = parent;
	}
	return path.resolve(__dirname, '..', '..');
}

export function fakeExtensionContext(): vscode.ExtensionContext {
	const store = new Map<string, unknown>();
	const root = packageRoot();
	return {
		subscriptions: [],
		workspaceState: {
			get: (k: string, d?: unknown) => (store.has(`ws:${k}`) ? store.get(`ws:${k}`) : d),
			update: async (k: string, v: unknown) => {
				store.set(`ws:${k}`, v);
			},
			keys: () => [...store.keys()].filter(k => k.startsWith('ws:')).map(k => k.slice(3)),
		},
		globalState: {
			get: (k: string, d?: unknown) => (store.has(`g:${k}`) ? store.get(`g:${k}`) : d),
			update: async (k: string, v: unknown) => {
				store.set(`g:${k}`, v);
			},
			keys: () => [...store.keys()].filter(k => k.startsWith('g:')).map(k => k.slice(2)),
			setKeysForSync: () => undefined,
		},
		extensionUri: { fsPath: root },
		extensionPath: root,
		storageUri: undefined,
		globalStorageUri: { fsPath: homeRoot() },
		logUri: { fsPath: homeRoot() },
		storagePath: undefined,
		globalStoragePath: homeRoot(),
		logPath: homeRoot(),
		extensionMode: 3,
		secrets: {
			get: async (key: string) => secretGet(key),
			store: async (key: string, value: string) => {
				await secretStore(key, value);
			},
			delete: async (key: string) => {
				await secretDelete(key);
			},
			onDidChange: () => ({ dispose() {} }),
		},
		environmentVariableCollection: {},
		extension: {},
		asAbsolutePath: (p: string) => path.join(root, p),
		languageModelAccessInformation: {},
	} as unknown as vscode.ExtensionContext;
}

export function defaultHarnessConfig(numCtx: number, weak: boolean): Record<string, unknown> {
	return {
		'codeforge.ai.autoApproveEdits': true,
		'codeforge.ai.autoApprove': [
			'shell',
			'dotnet',
			'edit',
			'write',
			'apply_patch',
			'delete',
			'rename',
			'git_add',
			'git_commit',
		],
		'codeforge.ai.contextBudget': numCtx,
		'codeforge.ai.previewEdits': false,
		'codeforge.ai.weakModelMode': weak ? 'on' : 'off',
		'codeforge.ai.shellSandbox': 'unrestricted',
		'codeforge.ai.fullAgentFreedom': true,
		'codeforge.ai.knowledgePrefetch': false,
		'codeforge.ai.browserHeadless': true,
		'codeforge.ai.computerInteractive': false,
	};
}

export function catalogHomeDir(): string {
	return path.join(os.homedir(), '.CodeForge');
}

export function tmpHomePrefix(): string {
	return path.join(os.tmpdir(), 'cf-harness-home-');
}
