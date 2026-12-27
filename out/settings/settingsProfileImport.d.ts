/**
 * Read codeforge.ai.settings.v1 from sibling VS Code profile state.vscdb files
 * (installed CodeForge vs vscode:dev) so servers can be unified on disk.
 */
import type { AiSettingsState } from './aiSettingsStore';
export declare function readSettingsFromProfileDbs(log?: (line: string) => void): Promise<AiSettingsState[]>;
