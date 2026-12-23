import * as os from 'os';
import * as path from 'path';
import type * as vscode from 'vscode';
import { homeRoot } from '../storage/paths';

export function packageRoot(): string {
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
			get: async () => undefined,
			store: async () => undefined,
			delete: async () => undefined,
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
