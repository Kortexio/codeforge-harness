"use strict";
/**
 * Persist Settings edits for skills and rules loaded from disk.
 * Writes the source file. A disabled item stays on disk with enabled: false.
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
exports.writeDiskSkill = writeDiskSkill;
exports.writeDiskRule = writeDiskRule;
const fs = __importStar(require("fs/promises"));
const skillsRulesLoader_1 = require("./skillsRulesLoader");
function yamlScalar(value) {
    if (value === '')
        return '""';
    if (/[:#\n"'\\]|^\s|\s$/.test(value) || value === 'true' || value === 'false') {
        return JSON.stringify(value);
    }
    return value;
}
function renderMeta(meta) {
    const lines = [];
    for (const [key, value] of Object.entries(meta)) {
        if (value === undefined)
            continue;
        if (Array.isArray(value)) {
            lines.push(`${key}:`);
            for (const item of value) {
                lines.push(`  - ${yamlScalar(String(item))}`);
            }
            continue;
        }
        if (typeof value === 'boolean') {
            lines.push(`${key}: ${value ? 'true' : 'false'}`);
            continue;
        }
        lines.push(`${key}: ${yamlScalar(String(value))}`);
    }
    return lines.join('\n');
}
function titleKey(meta) {
    if (typeof meta.title === 'string' && typeof meta.name !== 'string')
        return 'title';
    return 'name';
}
async function writeDiskSkill(filePath, patch) {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = (0, skillsRulesLoader_1.parseFrontmatter)(raw);
    const meta = { ...parsed.meta };
    meta[titleKey(meta)] = patch.title;
    meta.description = patch.description;
    meta.triggers = patch.triggers;
    meta.enabled = patch.enabled;
    const body = patch.content.replace(/\s+$/, '');
    await fs.writeFile(filePath, `---\n${renderMeta(meta)}\n---\n\n${body}\n`, 'utf8');
}
async function writeDiskRule(filePath, patch) {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = (0, skillsRulesLoader_1.parseFrontmatter)(raw);
    const meta = { ...parsed.meta };
    meta[titleKey(meta)] = patch.title;
    meta.description = patch.description;
    meta.alwaysApply = patch.alwaysApply;
    if (patch.globs.length) {
        meta.globs = patch.globs;
    }
    else {
        delete meta.globs;
        delete meta.paths;
    }
    meta.enabled = patch.enabled;
    const body = patch.content.replace(/\s+$/, '');
    await fs.writeFile(filePath, `---\n${renderMeta(meta)}\n---\n\n${body}\n`, 'utf8');
}
//# sourceMappingURL=diskItemStore.js.map