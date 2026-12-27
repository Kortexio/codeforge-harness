import type { HarnessLlm } from './runAgent';
export interface CatalogLlm extends HarnessLlm {
    serverName?: string;
}
export declare function loadCatalogLlm(opts?: {
    serverId?: string;
    model?: string;
}): CatalogLlm;
/** Same weak/strong switch the CodeForge chat uses (`codeforge.ai.weakModelMode`). */
export declare function catalogWeakProfile(): boolean;
export declare function catalogRunLimits(): {
    maxSteps: number;
    hardCap: number;
};
