/**
 * Persist and merge editable governance (skills / rules / policies / guardrails).
 */
import * as vscode from 'vscode';
import { GovernanceState, GovernanceItem, GovernanceKind, GuardrailRuntimeConfig } from './types';
/** Instruction blocks are never cut: whole text when it fits, otherwise the one-line description. */
export declare function fitInstruction(title: string, content: string, description: string | undefined, remaining: number): {
    text: string;
    full: boolean;
} | undefined;
export declare class GovernanceStore {
    private readonly context;
    private readonly _onDidChange;
    readonly onDidChange: vscode.Event<GovernanceState>;
    private migrating;
    constructor(context: vscode.ExtensionContext);
    getState(): GovernanceState;
    save(state: GovernanceState): Promise<void>;
    upsert(item: GovernanceItem): Promise<void>;
    setEnabled(kind: GovernanceKind, id: string, enabled: boolean): Promise<void>;
    remove(kind: GovernanceKind, id: string): Promise<void>;
    resetBuiltin(kind: GovernanceKind, id: string): Promise<void>;
    createDraft(kind: GovernanceKind): GovernanceItem;
    buildPromptSection(task: string, opts?: {
        forceSkillIds?: string[];
        charBudget?: number;
        contractClass?: 'weak' | 'strong';
    }): string;
    runtimeConfig(overrides?: Partial<GuardrailRuntimeConfig>): GuardrailRuntimeConfig;
}
export declare function buildGovernancePrompt(state: GovernanceState, task: string, opts?: {
    forceSkillIds?: string[];
    charBudget?: number;
    contractClass?: 'weak' | 'strong';
}): string;
export declare function initGovernanceStore(context: vscode.ExtensionContext): GovernanceStore;
export declare function getGovernanceStore(): GovernanceStore;
