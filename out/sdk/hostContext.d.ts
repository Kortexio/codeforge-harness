import type * as vscode from 'vscode';
/** Repo / package root. Works from `out/sdk` and from ts-jest under `src/nodejs/sdk`. */
export declare function packageRoot(): string;
export declare function fakeExtensionContext(): vscode.ExtensionContext;
export declare function defaultHarnessConfig(numCtx: number, weak: boolean): Record<string, unknown>;
export declare function catalogHomeDir(): string;
export declare function tmpHomePrefix(): string;
