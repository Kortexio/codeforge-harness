/**
 * Disk secret vault for the headless SDK.
 * VS Code SecretStorage is not available here. Keys live in {home}/ai/secrets.json.
 */
export interface DiskSecretsFile {
    servers?: Record<string, {
        apiKey?: string;
    }>;
    mcp?: Record<string, {
        apiKey?: string;
        env?: Record<string, string>;
        headers?: Record<string, string>;
    }>;
    embeddingApiKey?: string;
    raw?: Record<string, string>;
}
export declare function secretsFile(): string;
export declare function readDiskSecrets(): DiskSecretsFile;
export declare function writeDiskSecrets(data: DiskSecretsFile): Promise<void>;
export declare function secretGet(key: string): string | undefined;
export declare function secretStore(key: string, value: string): Promise<void>;
export declare function secretDelete(key: string): Promise<void>;
export declare function serverApiKey(serverId: string): string | undefined;
