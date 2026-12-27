/**
 * web_download: fetch an http(s) URL into a workspace file.
 * The target must stay inside the workspace; the body is size-capped and hashed.
 */
export declare const DEFAULT_DOWNLOAD_MAX_MB = 200;
export declare const HARD_DOWNLOAD_MAX_MB = 2048;
export declare function resolveDownloadTarget(workspaceRoot: string | null | undefined, rel: string): string | {
    error: string;
};
export interface DownloadOptions {
    workspaceRoot?: string | null;
    maxMb?: number;
    overwrite?: boolean;
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
}
export declare function webDownload(url: string, rel: string, opts?: DownloadOptions): Promise<string>;
