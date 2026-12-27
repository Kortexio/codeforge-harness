/**
 * ~/.CodeForge/cli-config.json and the CLI status line.
 */
export interface CliConfig {
    statusline: string;
    model?: string;
    serverId?: string;
}
export declare const DEFAULT_CLI_CONFIG: CliConfig;
export declare function readCliConfig(file?: string): CliConfig;
export declare function writeCliConfig(config: CliConfig, file?: string): void;
export declare function formatStatusline(template: string, vars: {
    model?: string;
    workspace?: string;
    server?: string;
}): string;
