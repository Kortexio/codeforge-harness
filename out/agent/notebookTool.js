"use strict";
/**
 * Edit Jupyter .ipynb cells (EditNotebook parity).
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
exports.editNotebook = editNotebook;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
function cellSource(cell) {
    return Array.isArray(cell.source) ? cell.source.join('') : String(cell.source ?? '');
}
function setCellSource(cell, text) {
    cell.source = text.endsWith('\n') ? text : text + '\n';
}
async function editNotebook(opts) {
    const rel = opts.path.replace(/\\/g, '/');
    const abs = path.isAbsolute(rel)
        ? rel
        : path.join(opts.workspaceRoot || process.cwd(), rel);
    let nb;
    try {
        nb = JSON.parse(await fs.readFile(abs, 'utf8'));
    }
    catch (err) {
        if (opts.isNewCell) {
            nb = {
                nbformat: 4,
                nbformat_minor: 5,
                metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
                cells: [],
            };
        }
        else {
            return `Error: cannot read notebook: ${err instanceof Error ? err.message : String(err)}`;
        }
    }
    if (!Array.isArray(nb.cells))
        nb.cells = [];
    const idx = Math.max(0, Math.floor(opts.cellIndex));
    const lang = (opts.cellLanguage || 'python').toLowerCase();
    const cellType = lang === 'markdown' || lang === 'md' ? 'markdown' : 'code';
    if (opts.isNewCell || idx >= nb.cells.length) {
        const insertAt = Math.min(idx, nb.cells.length);
        const cell = {
            cell_type: cellType,
            metadata: {},
            source: '',
            ...(cellType === 'code' ? { outputs: [], execution_count: null } : {}),
        };
        setCellSource(cell, opts.newSource);
        nb.cells.splice(insertAt, 0, cell);
        await fs.writeFile(abs, JSON.stringify(nb, null, 1), 'utf8');
        return `Inserted ${cellType} cell at index ${insertAt} in ${rel}`;
    }
    const cell = nb.cells[idx];
    const before = cellSource(cell).slice(0, 200);
    if (opts.cellLanguage) {
        cell.cell_type = cellType;
        if (cellType === 'code' && !cell.outputs) {
            cell.outputs = [];
            cell.execution_count = null;
        }
    }
    setCellSource(cell, opts.newSource);
    await fs.writeFile(abs, JSON.stringify(nb, null, 1), 'utf8');
    return [
        `Updated cell ${idx} (${cell.cell_type}) in ${rel}`,
        `Previous preview: ${before.replace(/\n/g, ' ').slice(0, 120)}`,
    ].join('\n');
}
//# sourceMappingURL=notebookTool.js.map