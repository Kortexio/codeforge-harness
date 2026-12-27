/**
 * Optional remote worker: same local worker binary on another machine.
 * The laptop SecretStorage is not read. The remote machine supplies its own model URL and key.
 */
export interface RemoteWorkerRequest {
    host: string;
    repoUrl: string;
    branch: string;
    task: string;
    modelBaseUrl: string;
    modelApiKey: string;
    sourceWorkspace: string;
}
export interface RemoteWorkerResult {
    ok: boolean;
    branch: string;
    oracleLog: string;
    detail: string;
}
export declare function remoteCloneDir(): string;
export declare function prepareRemoteWorkspace(sourceWorkspace: string, cloneDir: string): string[];
export declare function runRemoteWorker(request: RemoteWorkerRequest): RemoteWorkerResult;
