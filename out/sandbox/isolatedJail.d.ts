/**
 * Per-OS file jail for sandbox level `isolated`.
 * Missing helpers fail closed — never fall back to restricted while reporting isolated.
 */
import type { SandboxOptions, SandboxResult } from './runtime';
export declare function commandOnPath(bin: string): boolean;
export declare function isolatedHelperAvailable(): boolean;
export declare function runIsolatedJail(opts: SandboxOptions, env: NodeJS.ProcessEnv, spawnOnce: (shell: string, args: string[], spawnOpts: {
    cwd: string;
    env: NodeJS.ProcessEnv;
    windowsHide: boolean;
    windowsVerbatimArguments?: boolean;
}, level: 'isolated', opts: SandboxOptions) => Promise<SandboxResult>): Promise<SandboxResult>;
