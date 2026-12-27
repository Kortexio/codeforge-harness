"use strict";
/**
 * Disk secret vault for the headless SDK.
 * VS Code SecretStorage is not available here. Keys live in {home}/ai/secrets.json.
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
exports.secretsFile = secretsFile;
exports.readDiskSecrets = readDiskSecrets;
exports.writeDiskSecrets = writeDiskSecrets;
exports.secretGet = secretGet;
exports.secretStore = secretStore;
exports.secretDelete = secretDelete;
exports.serverApiKey = serverApiKey;
const fs = __importStar(require("fs"));
const fsp = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
function secretsFile() {
    return path.join((0, paths_1.homeRoot)(), 'ai', 'secrets.json');
}
function readFile() {
    try {
        const raw = JSON.parse(fs.readFileSync(secretsFile(), 'utf8'));
        return raw && typeof raw === 'object' ? raw : {};
    }
    catch {
        return {};
    }
}
async function writeFile(data) {
    const file = secretsFile();
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
    await fsp.rename(tmp, file);
}
function readDiskSecrets() {
    return readFile();
}
async function writeDiskSecrets(data) {
    await writeFile(data);
}
function secretGet(key) {
    const data = readFile();
    if (data.raw?.[key])
        return data.raw[key];
    const server = /^codeforge\.ai\.server\.(.+)\.apiKey$/.exec(key);
    if (server)
        return data.servers?.[server[1]]?.apiKey;
    const mcpKey = /^codeforge\.ai\.mcp\.(.+)\.(apiKey|env|headers)$/.exec(key);
    if (mcpKey) {
        const entry = data.mcp?.[mcpKey[1]];
        if (!entry)
            return undefined;
        if (mcpKey[2] === 'apiKey')
            return entry.apiKey;
        const rec = mcpKey[2] === 'env' ? entry.env : entry.headers;
        return rec ? JSON.stringify(rec) : undefined;
    }
    if (key === 'codeforge.ai.embeddingApiKey')
        return data.embeddingApiKey;
    return undefined;
}
async function secretStore(key, value) {
    const data = readFile();
    data.raw = { ...(data.raw ?? {}), [key]: value };
    const server = /^codeforge\.ai\.server\.(.+)\.apiKey$/.exec(key);
    if (server) {
        data.servers = { ...(data.servers ?? {}), [server[1]]: { apiKey: value } };
    }
    const mcpKey = /^codeforge\.ai\.mcp\.(.+)\.(apiKey|env|headers)$/.exec(key);
    if (mcpKey) {
        const prev = data.mcp?.[mcpKey[1]] ?? {};
        if (mcpKey[2] === 'apiKey')
            prev.apiKey = value;
        else {
            try {
                const parsed = JSON.parse(value);
                if (mcpKey[2] === 'env')
                    prev.env = parsed;
                else
                    prev.headers = parsed;
            }
            catch {
                /* keep raw */
            }
        }
        data.mcp = { ...(data.mcp ?? {}), [mcpKey[1]]: prev };
    }
    if (key === 'codeforge.ai.embeddingApiKey')
        data.embeddingApiKey = value;
    await writeFile(data);
}
async function secretDelete(key) {
    const data = readFile();
    if (data.raw)
        delete data.raw[key];
    const server = /^codeforge\.ai\.server\.(.+)\.apiKey$/.exec(key);
    if (server && data.servers)
        delete data.servers[server[1]];
    await writeFile(data);
}
function serverApiKey(serverId) {
    return readFile().servers?.[serverId]?.apiKey?.trim() || undefined;
}
//# sourceMappingURL=diskSecrets.js.map