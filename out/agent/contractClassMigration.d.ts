/**
 * One-shot migration from the legacy global weakModelMode setting
 * onto per-model ModelProfile.contractClass.
 */
import * as vscode from 'vscode';
export type ServerModels = {
    id: string;
    models: string[];
};
/**
 * If the legacy setting was on/force, stamp contractClass: weak on existing profiles
 * that do not already have an explicit choice. off/auto leaves profiles as auto.
 * Runs once per machine (globalState flag).
 */
export declare function migrateWeakModelModeToContractClass(context: vscode.ExtensionContext, servers: ServerModels[]): void;
