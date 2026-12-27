"use strict";
/**
 * Disk-backed execution traces under ~/.CodeForge/ai/traces/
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
exports.TraceService = void 0;
exports.initTrace = initTrace;
exports.getTrace = getTrace;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const agentPrefs_1 = require("../settings/agentPrefs");
const paths_1 = require("./paths");
const sessionContext_1 = require("./sessionContext");
class TraceService {
    output;
    events = [];
    sequence = 0;
    sessionId;
    runFile;
    constructor(output) {
        this.output = output;
    }
    setSession(sessionId) {
        this.sessionId = sessionId;
        if (sessionId) {
            this.runFile = path.join((0, paths_1.tracesDir)(), `${sessionId}-${Date.now()}.jsonl`);
        }
    }
    getLevel() {
        return (0, agentPrefs_1.readAiPref)('traceLevel', 'basic') || 'basic';
    }
    clear() {
        this.events = [];
    }
    getEvents() {
        return [...this.events];
    }
    record(partial) {
        const level = this.getLevel();
        if (level === 'none')
            return;
        const event = {
            ...partial,
            id: `t${++this.sequence}`,
            timestamp: new Date().toISOString(),
            sessionId: partial.sessionId ?? this.sessionId,
        };
        this.events.push(event);
        if (this.events.length > 500) {
            this.events.shift();
        }
        const line = this.format(event, level === 'detailed');
        this.output.appendLine(line);
        void this.appendDisk(event);
    }
    async appendDisk(event) {
        try {
            await (0, paths_1.ensureDir)((0, paths_1.tracesDir)());
            const file = this.runFile ??
                path.join((0, paths_1.tracesDir)(), `session-${new Date().toISOString().slice(0, 10)}.jsonl`);
            await fs.appendFile(file, JSON.stringify(event) + '\n', 'utf8');
        }
        catch {
            /* ignore disk errors */
        }
    }
    llm(opts) {
        this.record({
            type: 'llm',
            label: opts.label,
            durationMs: opts.durationMs,
            tokensIn: opts.tokensIn,
            tokensOut: opts.tokensOut,
            costEstimate: opts.costEstimate,
            detail: opts.detail,
        });
    }
    tool(opts) {
        this.record({
            type: 'tool',
            label: opts.name,
            durationMs: opts.durationMs,
            detail: opts.success ? opts.detail : `FAILED: ${opts.detail ?? ''}`,
        });
    }
    state(label, detail) {
        this.record({ type: 'state', label, detail });
    }
    info(label, detail) {
        this.record({ type: 'info', label, detail });
    }
    error(label, detail) {
        this.record({ type: 'error', label, detail });
    }
    showSummary() {
        const level = this.getLevel();
        if (level === 'none') {
            this.output.appendLine('[trace] Trace level is none');
            this.output.show();
            return;
        }
        const llms = this.events.filter(e => e.type === 'llm');
        const tools = this.events.filter(e => e.type === 'tool');
        const tokensIn = llms.reduce((s, e) => s + (e.tokensIn ?? 0), 0);
        const tokensOut = llms.reduce((s, e) => s + (e.tokensOut ?? 0), 0);
        const priced = llms.filter(e => e.costEstimate !== undefined);
        const cost = priced.reduce((s, e) => s + (e.costEstimate ?? 0), 0);
        const llmMs = llms.reduce((s, e) => s + (e.durationMs ?? 0), 0);
        const toolMs = tools.reduce((s, e) => s + (e.durationMs ?? 0), 0);
        this.output.appendLine('─── CodeForge AI Trace Summary ───');
        this.output.appendLine(`Events: ${this.events.length} | LLM calls: ${llms.length} | Tools: ${tools.length}`);
        this.output.appendLine(`Tokens in/out: ${tokensIn}/${tokensOut}${priced.length ? ` | Est. cost: $${cost.toFixed(4)}` : ''}`);
        this.output.appendLine(`LLM time: ${llmMs}ms | Tool time: ${toolMs}ms`);
        if (this.runFile) {
            this.output.appendLine(`Disk: ${this.runFile}`);
        }
        if (level === 'detailed') {
            for (const e of this.events.slice(-40)) {
                this.output.appendLine(this.format(e, true));
            }
        }
        this.output.appendLine('────────────────────────────────────');
        this.output.show();
    }
    format(event, detailed) {
        const parts = [
            `[${event.type}]`,
            event.label,
            event.durationMs !== undefined ? `${event.durationMs}ms` : undefined,
            event.tokensIn !== undefined ? `in=${event.tokensIn}` : undefined,
            event.tokensOut !== undefined ? `out=${event.tokensOut}` : undefined,
            event.costEstimate !== undefined ? `$${event.costEstimate.toFixed(4)}` : undefined,
        ].filter(Boolean);
        let line = parts.join(' ');
        if (event.type === 'error' && event.detail) {
            line += ` | ${event.detail.slice(0, 300)}`;
        }
        else if (detailed && event.detail) {
            line += ` | ${event.detail.slice(0, 200)}`;
        }
        return line;
    }
}
exports.TraceService = TraceService;
const traceSlots = new Map();
const traceFallback = { value: undefined };
function initTrace(output) {
    return (0, sessionContext_1.sessionBound)(traceSlots, traceFallback, () => new TraceService(output), true);
}
function getTrace() {
    return (0, sessionContext_1.sessionBoundGet)(traceSlots, traceFallback.value);
}
//# sourceMappingURL=traceService.js.map