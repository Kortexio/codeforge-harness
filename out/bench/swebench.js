"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.VERIFIED_DATASET = void 0;
exports.assertSwebenchInstance = assertSwebenchInstance;
exports.loadSwebenchInstance = loadSwebenchInstance;
exports.buildSwebenchTask = buildSwebenchTask;
exports.defaultSwebenchWorkDir = defaultSwebenchWorkDir;
exports.defaultSwebenchDatasetFile = defaultSwebenchDatasetFile;
exports.listSwebenchInstances = listSwebenchInstances;
exports.downloadSwebenchDataset = downloadSwebenchDataset;
exports.prepareSwebenchWorkspace = prepareSwebenchWorkspace;
exports.predictionFromPatch = predictionFromPatch;
exports.writeSwebenchPrediction = writeSwebenchPrediction;
exports.evaluateSwebenchPredictions = evaluateSwebenchPredictions;
exports.runSwebenchInstance = runSwebenchInstance;
exports.runSwebenchSuite = runSwebenchSuite;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const fsp = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const catalogLlm_1 = require("../sdk/catalogLlm");
const hostContext_1 = require("../sdk/hostContext");
const gitPatch_1 = require("../sdk/gitPatch");
const runAgent_1 = require("../sdk/runAgent");
exports.VERIFIED_DATASET = 'SWE-bench/SWE-bench_Verified';
const REQUIRED_FIELDS = [
    'instance_id',
    'repo',
    'base_commit',
    'problem_statement',
];
function git(cwd, args) {
    const r = (0, child_process_1.spawnSync)('git', ['-C', cwd, ...args], { encoding: 'utf8' });
    return { ok: r.status === 0, stdout: r.stdout || '', stderr: r.stderr || '' };
}
function gitBare(args, cwd) {
    const r = (0, child_process_1.spawnSync)('git', args, { cwd, encoding: 'utf8' });
    return { ok: r.status === 0, stdout: r.stdout || '', stderr: r.stderr || '' };
}
function assertSwebenchInstance(raw) {
    if (!raw || typeof raw !== 'object') {
        throw new Error('NotRun: SWE-bench instance is missing');
    }
    const row = raw;
    for (const field of REQUIRED_FIELDS) {
        if (typeof row[field] !== 'string' || !String(row[field]).trim()) {
            throw new Error(`NotRun: SWE-bench instance is missing ${field}`);
        }
    }
    return {
        instance_id: String(row.instance_id),
        repo: String(row.repo),
        base_commit: String(row.base_commit),
        problem_statement: String(row.problem_statement),
        patch: typeof row.patch === 'string' ? row.patch : undefined,
        test_patch: typeof row.test_patch === 'string' ? row.test_patch : undefined,
        hints_text: typeof row.hints_text === 'string' ? row.hints_text : undefined,
        version: typeof row.version === 'string' ? row.version : undefined,
        difficulty: typeof row.difficulty === 'string' ? row.difficulty : undefined,
        image: typeof row.image === 'string' ? row.image : undefined,
    };
}
function readInstancesFile(file) {
    if (!fs.existsSync(file)) {
        throw new Error(`NotRun: instances file not found: ${file}`);
    }
    const text = fs.readFileSync(file, 'utf8').trim();
    if (!text)
        throw new Error(`NotRun: instances file is empty: ${file}`);
    if (text.startsWith('[')) {
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed))
            throw new Error(`NotRun: instances file is not an array: ${file}`);
        return parsed.map(assertSwebenchInstance);
    }
    return text
        .split(/\r?\n/)
        .filter(Boolean)
        .map(line => assertSwebenchInstance(JSON.parse(line)));
}
function swebenchPython() {
    const win = path.join((0, hostContext_1.packageRoot)(), '.venv', 'Scripts', 'python.exe');
    const unix = path.join((0, hostContext_1.packageRoot)(), '.venv', 'bin', 'python');
    if (fs.existsSync(win))
        return win;
    if (fs.existsSync(unix))
        return unix;
    return process.platform === 'win32' ? 'python' : 'python3';
}
function fetchInstanceWithDatasets(dataset, instanceId) {
    const python = swebenchPython();
    const script = [
        'import json, sys',
        'from datasets import load_dataset',
        'dataset, instance_id = sys.argv[1], sys.argv[2]',
        'ds = load_dataset(dataset, split="test")',
        'for row in ds:',
        '    if row["instance_id"] == instance_id:',
        '        print(json.dumps(dict(row), default=str))',
        '        raise SystemExit(0)',
        'raise SystemExit(2)',
    ].join('\n');
    const ran = (0, child_process_1.spawnSync)(python, ['-c', script, dataset, instanceId], {
        encoding: 'utf8',
        timeout: 120_000,
        maxBuffer: 20 * 1024 * 1024,
    });
    if (ran.status !== 0 || !ran.stdout.trim()) {
        throw new Error(`NotRun: could not load ${instanceId} from ${dataset}: ${(ran.stderr || ran.stdout || 'datasets lookup failed').trim()}`);
    }
    return assertSwebenchInstance(JSON.parse(ran.stdout));
}
async function fetchVerifiedInstance(dataset, instanceId) {
    const where = encodeURIComponent(`"instance_id"='${instanceId.replace(/'/g, "''")}'`);
    const url = `https://datasets-server.huggingface.co/filter?dataset=${encodeURIComponent(dataset)}` +
        `&config=default&split=test&where=${where}&offset=0&length=1`;
    try {
        const res = await fetch(url);
        if (res.ok) {
            const body = (await res.json());
            const row = body.rows?.[0]?.row;
            if (row)
                return assertSwebenchInstance(row);
        }
    }
    catch {
        /* datasets-server is best-effort; the local datasets package is the fallback */
    }
    return fetchInstanceWithDatasets(dataset, instanceId);
}
async function loadSwebenchInstance(opts) {
    const instanceId = opts.instanceId.trim();
    if (!instanceId)
        throw new Error('NotRun: instance id is empty');
    if (opts.instancesFile) {
        const found = readInstancesFile(opts.instancesFile).find(row => row.instance_id === instanceId);
        if (!found)
            throw new Error(`NotRun: instance ${instanceId} not found in ${opts.instancesFile}`);
        return found;
    }
    const dataset = opts.dataset?.trim() || exports.VERIFIED_DATASET;
    const localDump = defaultSwebenchDatasetFile(dataset);
    if (fs.existsSync(localDump)) {
        const found = readInstancesFile(localDump).find(row => row.instance_id === instanceId);
        if (!found)
            throw new Error(`NotRun: instance ${instanceId} not found in ${localDump}`);
        return found;
    }
    const cacheDir = opts.cacheDir;
    const cacheFile = cacheDir ? path.join(cacheDir, `${dataset.replace(/[\\/]/g, '__')}__${instanceId}.json`) : '';
    if (cacheFile && fs.existsSync(cacheFile)) {
        return assertSwebenchInstance(JSON.parse(fs.readFileSync(cacheFile, 'utf8')));
    }
    const instance = await fetchVerifiedInstance(dataset, instanceId);
    if (cacheFile) {
        await fsp.mkdir(path.dirname(cacheFile), { recursive: true });
        await fsp.writeFile(cacheFile, JSON.stringify(instance, null, 2), 'utf8');
    }
    return instance;
}
/** Agent-visible task. Gold patch, test patch, and hidden tests stay out. */
function buildSwebenchTask(instance) {
    return [
        'Fix the following GitHub issue in this repository.',
        '',
        `Instance: ${instance.instance_id}`,
        `Repository: ${instance.repo}`,
        `Base commit: ${instance.base_commit}`,
        '',
        'Issue:',
        instance.problem_statement.trim(),
        '',
        'Edit the source so the issue is resolved. Do not change tests. Leave the fix in the working tree.',
    ].join('\n');
}
function repoCacheName(repo) {
    return repo.replace(/[\\/]/g, '__');
}
function defaultSwebenchWorkDir() {
    return path.join((0, hostContext_1.packageRoot)(), '.cache', 'swebench');
}
function defaultSwebenchDatasetFile(dataset = exports.VERIFIED_DATASET) {
    return path.join(defaultSwebenchWorkDir(), 'dataset', `${dataset.replace(/[\\/]/g, '__')}.jsonl`);
}
function listSwebenchInstances(opts = {}) {
    const file = opts.instancesFile || defaultSwebenchDatasetFile(opts.dataset?.trim() || exports.VERIFIED_DATASET);
    return readInstancesFile(file);
}
function downloadSwebenchDataset(opts = {}) {
    const dataset = opts.dataset?.trim() || exports.VERIFIED_DATASET;
    const outFile = path.resolve(opts.outFile || defaultSwebenchDatasetFile(dataset));
    const python = swebenchPython();
    const script = path.join((0, hostContext_1.packageRoot)(), 'scripts', 'download_swebench.py');
    if (!fs.existsSync(script)) {
        throw new Error(`NotRun: missing download script ${script}`);
    }
    const ran = (0, child_process_1.spawnSync)(python, [script, dataset, outFile], {
        encoding: 'utf8',
        timeout: 10 * 60 * 1000,
        maxBuffer: 20 * 1024 * 1024,
    });
    if (ran.status !== 0) {
        throw new Error(`NotRun: dataset download failed: ${(ran.stderr || ran.stdout || 'unknown error').trim()}`);
    }
    const rows = readInstancesFile(outFile);
    if (dataset === exports.VERIFIED_DATASET && rows.length !== 500) {
        throw new Error(`NotRun: expected 500 Verified instances, found ${rows.length} in ${outFile}`);
    }
    if (!rows.length) {
        throw new Error(`NotRun: downloaded dataset is empty: ${outFile}`);
    }
    return { dataset, path: outFile, instances: rows.length };
}
async function prepareSwebenchWorkspace(instance, opts) {
    const workDir = path.resolve(opts.workDir);
    const cacheDir = path.join(workDir, 'repos', repoCacheName(instance.repo));
    const workspace = path.join(workDir, 'instances', instance.instance_id);
    const cloneUrl = opts.cloneUrl?.trim() || `https://github.com/${instance.repo}.git`;
    await fsp.mkdir(path.dirname(cacheDir), { recursive: true });
    if (!fs.existsSync(path.join(cacheDir, '.git'))) {
        await fsp.rm(cacheDir, { recursive: true, force: true });
        const cloned = gitBare(['clone', cloneUrl, cacheDir]);
        if (!cloned.ok) {
            throw new Error(`NotRun: git clone failed for ${cloneUrl}: ${cloned.stderr.trim() || cloned.stdout.trim()}`);
        }
    }
    else if (!opts.cloneUrl) {
        git(cacheDir, ['fetch', '--tags', 'origin']);
    }
    git(cacheDir, ['config', 'core.autocrlf', 'false']);
    await fsp.rm(workspace, { recursive: true, force: true });
    await fsp.mkdir(path.dirname(workspace), { recursive: true });
    const local = gitBare(['clone', cacheDir, workspace]);
    if (!local.ok) {
        throw new Error(`NotRun: local clone failed for ${instance.instance_id}: ${local.stderr.trim()}`);
    }
    git(workspace, ['config', 'core.autocrlf', 'false']);
    const checked = git(workspace, ['checkout', '--force', instance.base_commit]);
    if (!checked.ok) {
        throw new Error(`NotRun: checkout ${instance.base_commit} failed for ${instance.instance_id}: ${checked.stderr.trim()}`);
    }
    git(workspace, ['reset', '--hard', instance.base_commit]);
    git(workspace, ['clean', '-fdx']);
    const head = git(workspace, ['rev-parse', 'HEAD']);
    if (!head.ok || head.stdout.trim() !== instance.base_commit) {
        throw new Error(`NotRun: workspace HEAD is ${head.stdout.trim() || 'unknown'}, expected ${instance.base_commit}`);
    }
    return workspace;
}
function predictionFromPatch(instance, model, patch) {
    return {
        instance_id: instance.instance_id,
        model_name_or_path: model,
        model_patch: patch,
    };
}
async function writeSwebenchPrediction(file, prediction) {
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const normalized = {
        ...prediction,
        model_patch: prediction.model_patch.replace(/\r\n/g, '\n'),
    };
    await fsp.writeFile(file, `${JSON.stringify(normalized)}\n`, 'utf8');
}
function evaluateSwebenchPredictions(opts) {
    const python = swebenchPython();
    const probe = (0, child_process_1.spawnSync)(python, ['-c', 'import swebench'], { encoding: 'utf8' });
    if (probe.status !== 0) {
        throw new Error('NotRun: swebench is not installed. Create .venv and pip install swebench.');
    }
    const docker = (0, child_process_1.spawnSync)('docker', ['info'], { encoding: 'utf8' });
    if (docker.status !== 0) {
        throw new Error('NotRun: Docker daemon is not running; official SWE-bench evaluation needs Docker.');
    }
    fs.mkdirSync(opts.reportDir, { recursive: true });
    const evalScript = path.join((0, hostContext_1.packageRoot)(), 'scripts', 'swebench_eval.py');
    if (!fs.existsSync(evalScript)) {
        throw new Error(`NotRun: missing evaluator wrapper ${evalScript}`);
    }
    const args = [
        evalScript,
        '--dataset_name',
        opts.dataset,
        '--predictions_path',
        opts.predictionsPath,
        '--instance_ids',
        opts.instanceId,
        '--max_workers',
        '1',
        '--run_id',
        opts.runId,
        '--report_dir',
        opts.reportDir,
    ];
    const ran = (0, child_process_1.spawnSync)(python, args, {
        encoding: 'utf8',
        cwd: opts.reportDir,
        timeout: 45 * 60 * 1000,
    });
    const reportCandidates = [
        path.join(opts.reportDir, 'logs', 'evaluation', opts.runId, 'results.json'),
        path.join(opts.reportDir, 'logs', 'run_evaluation', opts.runId, 'results.json'),
        path.join(opts.reportDir, `${opts.runId}.json`),
        ...fs
            .readdirSync(opts.reportDir)
            .filter(name => name.endsWith(`.${opts.runId}.json`))
            .map(name => path.join(opts.reportDir, name)),
    ];
    const reportPath = reportCandidates.find(file => fs.existsSync(file));
    let resolved = null;
    if (reportPath) {
        const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
        const ids = Array.isArray(report.resolved)
            ? report.resolved
            : report.resolved_ids ||
                (report.resolved && typeof report.resolved === 'object' ? Object.keys(report.resolved) : []);
        resolved = ids.includes(opts.instanceId);
    }
    return {
        runId: opts.runId,
        resolved,
        reportPath,
        stdout: ran.stdout || '',
        stderr: ran.stderr || '',
        status: ran.status,
    };
}
async function runSwebenchInstance(opts) {
    const dataset = opts.dataset?.trim() || exports.VERIFIED_DATASET;
    const workDir = path.resolve(opts.workDir || defaultSwebenchWorkDir());
    const instance = await loadSwebenchInstance({
        dataset,
        instanceId: opts.instanceId,
        instancesFile: opts.instancesFile,
        cacheDir: path.join(workDir, 'dataset'),
    });
    const task = buildSwebenchTask(instance);
    if (instance.patch && task.includes(instance.patch.trim())) {
        throw new Error('NotRun: task leaked the gold patch');
    }
    const workspace = await prepareSwebenchWorkspace(instance, {
        workDir,
        cloneUrl: opts.cloneUrl,
    });
    const llm = opts.llm ?? (0, catalogLlm_1.loadCatalogLlm)();
    const limits = (0, catalogLlm_1.catalogRunLimits)();
    const agent = await (0, runAgent_1.runAgent)({
        workspace,
        task,
        llm,
        limits: {
            maxSteps: opts.maxSteps ?? limits.maxSteps,
            hardCap: opts.hardCap ?? limits.hardCap,
            timeoutMs: opts.timeoutMs ?? 45 * 60 * 1000,
        },
        weakProfile: opts.weakProfile ?? (0, catalogLlm_1.catalogWeakProfile)(),
        mode: 'agent',
        connectMcp: false,
    });
    const scored = (0, gitPatch_1.collectGitPatch)(workspace, { exclude: ['.CodeForge'] });
    if (scored.error) {
        throw new Error(`NotRun: could not collect the SWE-bench patch: ${scored.error}`);
    }
    const prediction = predictionFromPatch(instance, llm.model, scored.patch);
    const predictionsPath = opts.predictionsPath || path.join(workDir, 'predictions', `${instance.instance_id}.jsonl`);
    await writeSwebenchPrediction(predictionsPath, prediction);
    const result = {
        instance,
        workspace,
        task,
        prediction,
        predictionsPath,
        loopExit: agent.loopExit,
        agent,
    };
    if (opts.evaluate) {
        result.evaluation = evaluateSwebenchPredictions({
            dataset,
            predictionsPath,
            instanceId: instance.instance_id,
            runId: opts.runId || `harness-${instance.instance_id}`,
            reportDir: path.join(workDir, 'eval', instance.instance_id),
        });
    }
    return result;
}
function readProgress(file) {
    if (!fs.existsSync(file))
        return [];
    return fs
        .readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .filter(Boolean)
        .map(line => JSON.parse(line));
}
function writeSuiteSummary(file, result) {
    fs.writeFileSync(file, JSON.stringify(result, null, 2), 'utf8');
}
function rebuildSuitePredictions(predictionsDir, outFile, ids) {
    const lines = [];
    for (const id of ids) {
        const file = path.join(predictionsDir, `${id}.jsonl`);
        if (!fs.existsSync(file))
            continue;
        const line = fs.readFileSync(file, 'utf8').trim();
        if (line)
            lines.push(line);
    }
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, lines.length ? `${lines.join('\n')}\n` : '', 'utf8');
}
function removeInstanceImage(image) {
    if (!image)
        return;
    (0, child_process_1.spawnSync)('docker', ['rmi', '-f', image], { encoding: 'utf8' });
}
async function runSwebenchSuite(opts = {}) {
    const dataset = opts.dataset?.trim() || exports.VERIFIED_DATASET;
    const workDir = path.resolve(opts.workDir || defaultSwebenchWorkDir());
    const instancesFile = opts.instancesFile || defaultSwebenchDatasetFile(dataset);
    if (!fs.existsSync(instancesFile)) {
        downloadSwebenchDataset({ dataset, outFile: instancesFile });
    }
    let instances = listSwebenchInstances({ dataset, instancesFile });
    if (opts.limit && opts.limit > 0)
        instances = instances.slice(0, opts.limit);
    if (!instances.length)
        throw new Error('NotRun: suite has no instances');
    const suiteDir = path.join(workDir, 'suite');
    const progressPath = path.join(suiteDir, 'progress.jsonl');
    const predictionsDir = path.join(workDir, 'predictions');
    const predictionsPath = path.join(suiteDir, 'predictions.jsonl');
    const summaryPath = path.join(suiteDir, 'summary.json');
    await fsp.mkdir(suiteDir, { recursive: true });
    await fsp.mkdir(predictionsDir, { recursive: true });
    const resume = opts.resume !== false;
    const previous = resume ? readProgress(progressPath) : [];
    const done = new Map(previous.map(row => [row.instance_id, row]));
    if (!resume && fs.existsSync(progressPath))
        await fsp.rm(progressPath, { force: true });
    const records = [];
    for (const instance of instances) {
        const cached = done.get(instance.instance_id);
        if (cached) {
            records.push(cached);
            opts.onProgress?.(cached, records.length, instances.length);
            continue;
        }
        const started = Date.now();
        let record;
        try {
            const result = await runSwebenchInstance({
                instanceId: instance.instance_id,
                dataset,
                instancesFile,
                workDir,
                cloneUrl: opts.cloneUrl,
                llm: opts.llm,
                predictionsPath: path.join(predictionsDir, `${instance.instance_id}.jsonl`),
                weakProfile: opts.weakProfile,
                timeoutMs: opts.timeoutMs,
                maxSteps: opts.maxSteps,
                hardCap: opts.hardCap,
                evaluate: opts.evaluate,
                runId: `${opts.runId || 'harness-verified'}-${instance.instance_id}`,
            });
            record = {
                instance_id: instance.instance_id,
                loopExit: result.loopExit,
                patchBytes: result.prediction.model_patch.length,
                resolved: result.evaluation ? result.evaluation.resolved : null,
                elapsedMs: result.agent.elapsedMs,
            };
            if (opts.cleanWorkspace !== false) {
                await fsp.rm(result.workspace, { recursive: true, force: true }).catch(() => undefined);
            }
            if (opts.evaluate && opts.cleanImages !== false) {
                removeInstanceImage(instance.image);
            }
        }
        catch (err) {
            record = {
                instance_id: instance.instance_id,
                loopExit: 'not_run',
                patchBytes: 0,
                resolved: false,
                elapsedMs: Date.now() - started,
                error: err instanceof Error ? err.message : String(err),
            };
        }
        records.push(record);
        await fsp.appendFile(progressPath, `${JSON.stringify(record)}\n`, 'utf8');
        rebuildSuitePredictions(predictionsDir, predictionsPath, records.map(row => row.instance_id));
        const snapshot = {
            dataset,
            total: instances.length,
            completed: records.length,
            resolved: records.filter(row => row.resolved === true).length,
            predictionsPath,
            progressPath,
            summaryPath,
        };
        writeSuiteSummary(summaryPath, snapshot);
        opts.onProgress?.(record, records.length, instances.length);
    }
    rebuildSuitePredictions(predictionsDir, predictionsPath, records.map(row => row.instance_id));
    const result = {
        dataset,
        total: instances.length,
        completed: records.length,
        resolved: records.filter(row => row.resolved === true).length,
        predictionsPath,
        progressPath,
        summaryPath,
        records,
    };
    writeSuiteSummary(summaryPath, result);
    return result;
}
//# sourceMappingURL=swebench.js.map