"use strict";
/**
 * web_download: fetch an http(s) URL into a workspace file.
 * The target must stay inside the workspace; the body is size-capped and hashed.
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
exports.HARD_DOWNLOAD_MAX_MB = exports.DEFAULT_DOWNLOAD_MAX_MB = void 0;
exports.resolveDownloadTarget = resolveDownloadTarget;
exports.webDownload = webDownload;
const crypto_1 = require("crypto");
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const webTools_1 = require("../agent/webTools");
exports.DEFAULT_DOWNLOAD_MAX_MB = 200;
exports.HARD_DOWNLOAD_MAX_MB = 2048;
function resolveDownloadTarget(workspaceRoot, rel) {
    if (!workspaceRoot)
        return { error: 'Not run: web_download needs an open workspace folder.' };
    const target = String(rel ?? '').trim();
    if (!target)
        return { error: 'Error: path is required (workspace-relative file path)' };
    const root = path.resolve(workspaceRoot);
    const full = path.resolve(root, target);
    const relToRoot = path.relative(root, full);
    if (!relToRoot || relToRoot.startsWith('..') || path.isAbsolute(relToRoot)) {
        return { error: 'Error: path must be a file inside the workspace' };
    }
    return full;
}
async function webDownload(url, rel, opts = {}) {
    const blocked = (0, webTools_1.webFetchBlockedReason)(url);
    if (blocked)
        return blocked;
    const target = resolveDownloadTarget(opts.workspaceRoot, rel);
    if (typeof target !== 'string')
        return target.error;
    const maxMb = Math.max(1, Math.min(exports.HARD_DOWNLOAD_MAX_MB, Number(opts.maxMb) || exports.DEFAULT_DOWNLOAD_MAX_MB));
    const maxBytes = maxMb * 1024 * 1024;
    if (!opts.overwrite) {
        const exists = await fs.stat(target).then(() => true, () => false);
        if (exists)
            return `Error: ${rel} already exists. Pass overwrite: true to replace it.`;
    }
    const res = await (opts.fetchImpl ?? fetch)(url, { redirect: 'follow', signal: opts.signal });
    const finalBlocked = res.url ? (0, webTools_1.webFetchBlockedReason)(res.url) : null;
    if (finalBlocked)
        return `${finalBlocked} (after redirect to ${res.url})`;
    if (!res.ok)
        return `Error: HTTP ${res.status} ${res.statusText} for ${url}`;
    const declared = Number(res.headers.get('content-length') ?? '');
    if (Number.isFinite(declared) && declared > maxBytes) {
        return `Error: ${url} is ${Math.round(declared / 1024 / 1024)} MB, above max_mb ${maxMb}.`;
    }
    if (!res.body)
        return `Error: empty response body for ${url}`;
    await fs.mkdir(path.dirname(target), { recursive: true });
    const temp = `${target}.cf-download-${Date.now()}`;
    const hash = (0, crypto_1.createHash)('sha256');
    let bytes = 0;
    const handle = await fs.open(temp, 'w');
    try {
        const reader = res.body.getReader();
        for (;;) {
            const chunk = (await reader.read());
            if (chunk.done || !chunk.value)
                break;
            const value = chunk.value;
            bytes += value.byteLength;
            if (bytes > maxBytes) {
                await reader.cancel().catch(() => undefined);
                throw new Error(`download exceeded max_mb ${maxMb}`);
            }
            hash.update(value);
            await handle.write(value);
        }
    }
    catch (err) {
        await handle.close().catch(() => undefined);
        await fs.unlink(temp).catch(() => undefined);
        return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
    await handle.close();
    const encoding = (res.headers.get('content-encoding') ?? 'identity').toLowerCase();
    if (encoding === 'identity' && Number.isFinite(declared) && declared > 0 && bytes !== declared) {
        await fs.unlink(temp).catch(() => undefined);
        return `Error: received ${bytes} bytes but the server declared ${declared}`;
    }
    await fs.rename(temp, target);
    const relOut = path.relative(path.resolve(opts.workspaceRoot), target).replace(/\\/g, '/');
    return [
        `Downloaded ${url} to ${relOut}`,
        `bytes=${bytes} | sha256=${hash.digest('hex')} | contentType=${res.headers.get('content-type') ?? 'unknown'}`,
    ].join('\n');
}
//# sourceMappingURL=download.js.map