import { type HarnessLlm, type LoopExit, type RunAgentResult } from '../sdk/runAgent';
export declare const VERIFIED_DATASET = "SWE-bench/SWE-bench_Verified";
export interface SwebenchInstance {
    instance_id: string;
    repo: string;
    base_commit: string;
    problem_statement: string;
    patch?: string;
    test_patch?: string;
    hints_text?: string;
    version?: string;
    difficulty?: string;
    image?: string;
}
export interface SwebenchPrediction {
    instance_id: string;
    model_name_or_path: string;
    model_patch: string;
}
export interface LoadSwebenchOptions {
    dataset?: string;
    instanceId: string;
    instancesFile?: string;
    cacheDir?: string;
}
export interface PrepareSwebenchOptions {
    workDir: string;
    cloneUrl?: string;
}
export interface RunSwebenchOptions {
    instanceId: string;
    dataset?: string;
    instancesFile?: string;
    workDir?: string;
    cloneUrl?: string;
    llm?: HarnessLlm;
    predictionsPath?: string;
    weakProfile?: boolean;
    timeoutMs?: number;
    maxSteps?: number;
    hardCap?: number;
    evaluate?: boolean;
    runId?: string;
}
export interface RunSwebenchResult {
    instance: SwebenchInstance;
    workspace: string;
    task: string;
    prediction: SwebenchPrediction;
    predictionsPath: string;
    loopExit: LoopExit;
    agent: RunAgentResult;
    evaluation?: SwebenchEvaluation;
}
export interface SwebenchEvaluation {
    runId: string;
    resolved: boolean | null;
    reportPath?: string;
    stdout: string;
    stderr: string;
    status: number | null;
}
export declare function assertSwebenchInstance(raw: unknown): SwebenchInstance;
export declare function loadSwebenchInstance(opts: LoadSwebenchOptions): Promise<SwebenchInstance>;
/** Agent-visible task. Gold patch, test patch, and hidden tests stay out. */
export declare function buildSwebenchTask(instance: SwebenchInstance): string;
export declare function defaultSwebenchWorkDir(): string;
export declare function defaultSwebenchDatasetFile(dataset?: string): string;
export declare function listSwebenchInstances(opts?: {
    dataset?: string;
    instancesFile?: string;
}): SwebenchInstance[];
export declare function downloadSwebenchDataset(opts?: {
    dataset?: string;
    outFile?: string;
}): {
    dataset: string;
    path: string;
    instances: number;
};
export declare function prepareSwebenchWorkspace(instance: SwebenchInstance, opts: PrepareSwebenchOptions): Promise<string>;
export declare function predictionFromPatch(instance: SwebenchInstance, model: string, patch: string): SwebenchPrediction;
export declare function writeSwebenchPrediction(file: string, prediction: SwebenchPrediction): Promise<void>;
export declare function evaluateSwebenchPredictions(opts: {
    dataset: string;
    predictionsPath: string;
    instanceId: string;
    runId: string;
    reportDir: string;
}): SwebenchEvaluation;
export declare function runSwebenchInstance(opts: RunSwebenchOptions): Promise<RunSwebenchResult>;
export interface SwebenchSuiteRecord {
    instance_id: string;
    loopExit: LoopExit | 'not_run';
    patchBytes: number;
    resolved: boolean | null;
    elapsedMs: number;
    error?: string;
}
export interface RunSwebenchSuiteOptions {
    dataset?: string;
    instancesFile?: string;
    workDir?: string;
    cloneUrl?: string;
    llm?: HarnessLlm;
    weakProfile?: boolean;
    timeoutMs?: number;
    maxSteps?: number;
    hardCap?: number;
    evaluate?: boolean;
    runId?: string;
    resume?: boolean;
    limit?: number;
    cleanWorkspace?: boolean;
    cleanImages?: boolean;
    onProgress?: (record: SwebenchSuiteRecord, done: number, total: number) => void;
}
export interface RunSwebenchSuiteResult {
    dataset: string;
    total: number;
    completed: number;
    resolved: number;
    predictionsPath: string;
    progressPath: string;
    summaryPath: string;
    records: SwebenchSuiteRecord[];
}
export declare function runSwebenchSuite(opts?: RunSwebenchSuiteOptions): Promise<RunSwebenchSuiteResult>;
