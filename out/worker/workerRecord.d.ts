/**
 * On-disk record of a local worker that owns one chat session.
 */
export interface WorkerRecord {
    sessionId: string;
    workspace: string;
    pid: number;
    startedAt: string;
    state: 'running' | 'completed' | 'failed';
    task: string;
}
export declare function workersDir(): string;
export declare function workerRecordPath(sessionId: string): string;
export declare function workerSecretsPath(): string;
export declare function readWorkerRecord(sessionId: string): WorkerRecord | undefined;
export declare function writeWorkerRecord(record: WorkerRecord): void;
export declare function pidAlive(pid: number): boolean;
export declare function workerOwnsSession(sessionId: string): boolean;
export declare function readWorkerSecret(serverId: string): string | undefined;
export declare function writeWorkerSecret(serverId: string, apiKey: string): void;
