"use strict";
/**
 * Fire due automations while the IDE process is open.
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
exports.startAutomationScheduler = startAutomationScheduler;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const automationStore_1 = require("./automationStore");
let timer;
let running = false;
function cliPath(extensionPath) {
    const candidates = [
        path.join(extensionPath, '..', '..', 'scripts', 'codeforge-cli.mjs'),
        path.join(extensionPath, 'scripts', 'codeforge-cli.mjs'),
    ];
    return candidates.find(p => fs.existsSync(p));
}
async function runDue(extensionPath, log) {
    if (running)
        return;
    running = true;
    try {
        const cli = cliPath(extensionPath);
        if (!cli) {
            log?.appendLine('Automations: codeforge CLI not found');
            return;
        }
        for (const job of (0, automationStore_1.listAutomations)()) {
            if (!(0, automationStore_1.isAutomationDue)(job))
                continue;
            if (!fs.existsSync(job.workspace)) {
                log?.appendLine(`Automations: workspace missing for ${job.id}`);
                continue;
            }
            (0, automationStore_1.markAutomationRun)(job.id);
            await new Promise(resolve => {
                const child = (0, child_process_1.spawn)(process.execPath, [cli, 'agent', 'run', '--workspace', job.workspace, '--task', job.task], { cwd: job.workspace, windowsHide: true });
                child.on('close', code => {
                    log?.appendLine(`Automations: ${job.id} exited ${code ?? 'null'}`);
                    resolve();
                });
                child.on('error', err => {
                    log?.appendLine(`Automations: ${job.id} failed: ${err.message}`);
                    resolve();
                });
            });
        }
    }
    finally {
        running = false;
    }
}
function startAutomationScheduler(context, log) {
    if (timer)
        return;
    const tick = () => {
        void runDue(context.extensionPath, log);
    };
    timer = setInterval(tick, 30_000);
    context.subscriptions.push({
        dispose: () => {
            if (timer)
                clearInterval(timer);
            timer = undefined;
        },
    });
    tick();
}
//# sourceMappingURL=automationRunner.js.map