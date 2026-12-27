/**
 * Detect, generate, and load workspace AGENTS.md for the system prompt.
 */
import * as vscode from 'vscode';
import { VSCodeAIBridge } from '../bridge/vscodeBridge';
import { AiSettingsStore } from '../settings/aiSettingsStore';
export declare function agentsMdUri(): Promise<vscode.Uri | undefined>;
export declare function agentsMdExists(): Promise<boolean>;
/** Short excerpt: verify commands and facts the tree does not show. */
export declare function excerptAgentsMd(text: string): string;
export declare function readAgentsMd(): Promise<string | undefined>;
export declare function loadAgentsMdForPrompt(): Promise<string>;
export declare function generateAgentsMd(opts: {
    bridge: VSCodeAIBridge;
    store: AiSettingsStore;
    abortSignal?: AbortSignal;
}): Promise<{
    path: string;
    created: boolean;
    content: string;
}>;
