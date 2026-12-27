"use strict";
/**
 * Local CodeForge automations in ~/.CodeForge/automations/*.json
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
exports.parseScheduleMs = parseScheduleMs;
exports.isAutomationDue = isAutomationDue;
exports.listAutomations = listAutomations;
exports.writeAutomation = writeAutomation;
exports.markAutomationRun = markAutomationRun;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
const UNIT_MS = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
};
function parseScheduleMs(schedule) {
    const raw = schedule.trim().toLowerCase();
    const every = /^(?:every\s+)?(\d+)\s*([smh])$/.exec(raw);
    if (every) {
        const n = Number(every[1]);
        if (!Number.isFinite(n) || n <= 0)
            return undefined;
        return n * UNIT_MS[every[2]];
    }
    return undefined;
}
function isAutomationDue(record, now = Date.now()) {
    if (!record.enabled)
        return false;
    const interval = parseScheduleMs(record.schedule);
    if (!interval)
        return false;
    if (!record.lastRunAt)
        return true;
    const last = Date.parse(record.lastRunAt);
    if (!Number.isFinite(last))
        return true;
    return now - last >= interval;
}
function listAutomations(dir = (0, paths_1.automationsDir)()) {
    if (!fs.existsSync(dir))
        return [];
    const out = [];
    for (const name of fs.readdirSync(dir)) {
        if (!name.endsWith('.json'))
            continue;
        try {
            const raw = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
            const id = String(raw.id ?? name.replace(/\.json$/, '')).trim();
            const schedule = String(raw.schedule ?? '').trim();
            const workspace = String(raw.workspace ?? '').trim();
            const task = String(raw.task ?? '').trim();
            if (!id || !schedule || !workspace || !task)
                continue;
            out.push({
                id,
                schedule,
                workspace,
                task,
                enabled: raw.enabled !== false,
                lastRunAt: raw.lastRunAt ? String(raw.lastRunAt) : undefined,
            });
        }
        catch {
            /* skip broken files */
        }
    }
    return out;
}
function writeAutomation(record, dir = (0, paths_1.automationsDir)()) {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${record.id}.json`);
    fs.writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
    return file;
}
function markAutomationRun(id, at = new Date().toISOString(), dir = (0, paths_1.automationsDir)()) {
    const current = listAutomations(dir).find(a => a.id === id);
    if (!current)
        return;
    writeAutomation({ ...current, lastRunAt: at }, dir);
}
//# sourceMappingURL=automationStore.js.map