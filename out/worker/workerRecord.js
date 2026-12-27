"use strict";
/**
 * On-disk record of a local worker that owns one chat session.
 */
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
exports.workersDir = workersDir;
exports.workerRecordPath = workerRecordPath;
exports.workerSecretsPath = workerSecretsPath;
exports.readWorkerRecord = readWorkerRecord;
exports.writeWorkerRecord = writeWorkerRecord;
exports.pidAlive = pidAlive;
exports.workerOwnsSession = workerOwnsSession;
exports.readWorkerSecret = readWorkerSecret;
exports.writeWorkerSecret = writeWorkerSecret;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
function workersDir() {
    return path.join((0, paths_1.homeRoot)(), 'ai', 'workers');
}
function workerRecordPath(sessionId) {
    return path.join(workersDir(), `${sessionId}.json`);
}
function workerSecretsPath() {
    return path.join((0, paths_1.homeRoot)(), 'ai', 'worker-secrets.json');
}
function readWorkerRecord(sessionId) {
    try {
        const raw = JSON.parse(fs.readFileSync(workerRecordPath(sessionId), 'utf8'));
        if (!raw?.sessionId || !raw.pid)
            return undefined;
        return raw;
    }
    catch {
        return undefined;
    }
}
function writeWorkerRecord(record) {
    fs.mkdirSync(workersDir(), { recursive: true });
    fs.writeFileSync(workerRecordPath(record.sessionId), `${JSON.stringify(record, null, 2)}\n`, 'utf8');
}
function pidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0)
        return false;
    try {
        process.kill(pid, 0);
        return true;
    }
    catch {
        return false;
    }
}
function workerOwnsSession(sessionId) {
    const record = readWorkerRecord(sessionId);
    return !!record && record.state === 'running' && pidAlive(record.pid);
}
function readWorkerSecret(serverId) {
    const fromEnv = process.env.CODEFORGE_WORKER_API_KEY?.trim();
    if (fromEnv)
        return fromEnv;
    try {
        const raw = JSON.parse(fs.readFileSync(workerSecretsPath(), 'utf8'));
        const value = raw[serverId];
        return typeof value === 'string' && value.trim() ? value.trim() : undefined;
    }
    catch {
        return undefined;
    }
}
function writeWorkerSecret(serverId, apiKey) {
    const file = workerSecretsPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    let current = {};
    try {
        current = JSON.parse(fs.readFileSync(file, 'utf8'));
    }
    catch {
        current = {};
    }
    current[serverId] = apiKey;
    fs.writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
}
//# sourceMappingURL=workerRecord.js.map