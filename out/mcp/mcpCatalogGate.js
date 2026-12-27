"use strict";
/**
 * Path gate for catalog files that hold MCP credentials.
 * ai/mcps schema files are not catalog files and stay readable.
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
exports.MCP_CATALOG_REFUSAL = void 0;
exports.mcpCatalogPaths = mcpCatalogPaths;
exports.mcpCatalogRefusal = mcpCatalogRefusal;
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
exports.MCP_CATALOG_REFUSAL = 'The MCP catalog holds credentials. Use mcp_call.';
const GATED_TOOLS = new Set(['read', 'list', 'shell', 'edit', 'write', 'apply_patch']);
function normalize(filePath) {
    return path.resolve(filePath).replace(/\\/g, '/').toLowerCase();
}
function mcpCatalogPaths(workspaceRoot) {
    const paths = [
        path.join((0, paths_1.homeRoot)(), 'mcp.json'),
        path.join(os.homedir(), '.cursor', 'mcp.json'),
    ];
    if (workspaceRoot) {
        paths.push(path.join(workspaceRoot, '.CodeForge', 'mcp.json'), path.join(workspaceRoot, '.cursor', 'mcp.json'));
    }
    return paths.map(normalize);
}
function mentionsCatalog(text, catalogs) {
    const normalized = text.replace(/\\/g, '/').toLowerCase();
    return catalogs.some(catalog => normalized.includes(catalog));
}
function mcpCatalogRefusal(name, args, workspaceRoot) {
    if (!GATED_TOOLS.has(name))
        return undefined;
    const catalogs = mcpCatalogPaths(workspaceRoot);
    if (name === 'shell') {
        return mentionsCatalog(String(args.command ?? ''), catalogs) ? exports.MCP_CATALOG_REFUSAL : undefined;
    }
    if (name === 'apply_patch') {
        const patch = String(args.patch ?? args.patchText ?? '');
        if (mentionsCatalog(patch, catalogs))
            return exports.MCP_CATALOG_REFUSAL;
    }
    const candidates = [args.path, args.oldPath, args.file].filter((value) => typeof value === 'string' && value.trim().length > 0);
    for (const candidate of candidates) {
        const absolute = path.isAbsolute(candidate)
            ? candidate
            : path.resolve(workspaceRoot || process.cwd(), candidate);
        if (catalogs.includes(normalize(absolute)))
            return exports.MCP_CATALOG_REFUSAL;
    }
    return undefined;
}
//# sourceMappingURL=mcpCatalogGate.js.map