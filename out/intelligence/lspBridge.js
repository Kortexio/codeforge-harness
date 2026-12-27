"use strict";
/**
 * LSP / code-intelligence helpers via VS Code language APIs.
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
exports.documentSymbolRanges = documentSymbolRanges;
exports.documentSymbols = documentSymbols;
exports.formatOutlineBlock = formatOutlineBlock;
exports.workspaceSymbols = workspaceSymbols;
exports.findReferences = findReferences;
exports.gotoDefinition = gotoDefinition;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
async function documentSymbolRanges(filePath) {
    const uri = resolveUri(filePath);
    const symbols = await vscode.commands.executeCommand('vscode.executeDocumentSymbolProvider', uri);
    if (!symbols?.length) {
        return [];
    }
    return collectSymbolRanges(symbols, 0);
}
async function documentSymbols(filePath) {
    const ranges = await documentSymbolRanges(filePath);
    if (!ranges.length) {
        return `No symbols found in ${filePath}`;
    }
    return ranges
        .map(s => {
        const pad = '  '.repeat(s.depth);
        return `${pad}${s.kind} ${s.name} @${s.startLine}`;
    })
        .join('\n');
}
/** Compact outline for read tool: `name (kind) L10-85`. */
function formatOutlineBlock(ranges, max = 40) {
    if (!ranges.length)
        return '';
    const lines = ranges.slice(0, max).map(s => {
        const pad = '  '.repeat(s.depth);
        return `${pad}${s.name} (${s.kind}) L${s.startLine}-${s.endLine}`;
    });
    const more = ranges.length > max ? `\n…[+${ranges.length - max} symbols; use symbols tool]` : '';
    return ['OUTLINE', ...lines].join('\n') + more;
}
async function workspaceSymbols(query) {
    const symbols = await vscode.commands.executeCommand('vscode.executeWorkspaceSymbolProvider', query);
    if (!symbols?.length) {
        return `No workspace symbols for "${query}"`;
    }
    return symbols
        .slice(0, 40)
        .map(s => `${s.kind} ${s.name} — ${vscode.workspace.asRelativePath(s.location.uri)}:${s.location.range.start.line + 1}`)
        .join('\n');
}
async function findReferences(filePath, line, character) {
    const uri = resolveUri(filePath);
    const position = new vscode.Position(Math.max(0, line - 1), Math.max(0, character));
    const locs = await vscode.commands.executeCommand('vscode.executeReferenceProvider', uri, position);
    if (!locs?.length) {
        return `No references at ${filePath}:${line}:${character}`;
    }
    return locs
        .slice(0, 50)
        .map(l => `${vscode.workspace.asRelativePath(l.uri)}:${l.range.start.line + 1}:${l.range.start.character}`)
        .join('\n');
}
async function gotoDefinition(filePath, line, character) {
    const uri = resolveUri(filePath);
    const position = new vscode.Position(Math.max(0, line - 1), Math.max(0, character));
    const defs = await vscode.commands.executeCommand('vscode.executeDefinitionProvider', uri, position);
    if (!defs?.length) {
        return `No definition at ${filePath}:${line}:${character}`;
    }
    return defs
        .slice(0, 10)
        .map(d => {
        if ('targetUri' in d) {
            const link = d;
            return `${vscode.workspace.asRelativePath(link.targetUri)}:${(link.targetRange?.start.line ?? 0) + 1}`;
        }
        const loc = d;
        return `${vscode.workspace.asRelativePath(loc.uri)}:${loc.range.start.line + 1}`;
    })
        .join('\n');
}
function resolveUri(filePath) {
    if (path.isAbsolute(filePath)) {
        return vscode.Uri.file(filePath);
    }
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!root) {
        throw new Error('No workspace folder open');
    }
    return vscode.Uri.file(path.join(root, filePath));
}
function collectSymbolRanges(symbols, depth) {
    const out = [];
    for (const s of symbols) {
        out.push({
            name: s.name,
            kind: vscode.SymbolKind[s.kind] ?? String(s.kind),
            startLine: s.range.start.line + 1,
            endLine: s.range.end.line + 1,
            depth,
        });
        if (s.children?.length) {
            out.push(...collectSymbolRanges(s.children, depth + 1));
        }
    }
    return out;
}
//# sourceMappingURL=lspBridge.js.map