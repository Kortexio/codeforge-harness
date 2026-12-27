"use strict";
/**
 * Tool names the Node harness announces for a mode / groups / weak profile.
 * Used by parity tests so Python and .NET can match this list.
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
exports.catalogToolNames = catalogToolNames;
exports.announcedToolNames = announcedToolNames;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const applyPatch_1 = require("../agent/applyPatch");
const toolPermissions_1 = require("../agent/toolPermissions");
const toolsets_1 = require("../agent/toolsets");
const agentPrefs_1 = require("../settings/agentPrefs");
const stateDb_1 = require("../storage/stateDb");
const hostContext_1 = require("./hostContext");
function catalogToolNames() {
    const file = path.join((0, hostContext_1.packageRoot)(), 'contract', 'agent-tools.json');
    const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
    return rows.map(row => String(row.function?.name || '')).filter(Boolean);
}
function announcedToolNames(opts) {
    const allNames = catalogToolNames();
    const mode = opts.mode || 'agent';
    const agentBuild = mode === 'agent';
    const configured = opts.toolGroups ??
        (opts.chatSession
            ? ['web', 'browser', 'computer', 'system', 'interaction', 'git', 'wiki', 'media']
            : (() => {
                try {
                    return (0, agentPrefs_1.readAiPref)('toolGroups', []) ?? [];
                }
                catch {
                    return [];
                }
            })());
    const groups = (0, toolPermissions_1.agentToolGroups)(configured, { agentBuild });
    const names = (0, toolsets_1.toolNamesFor)('implement', 'implement the task', {
        weakProfile: opts.weak,
        allNames,
        planMode: mode === 'plan',
        askMode: mode === 'ask',
        exploreOnly: mode === 'explore',
        mcpAvailable: opts.mcpAvailable === true,
        toolGroups: groups,
    });
    const surface = !opts.chatSession && !opts.weak
        ? 'edit-write'
        : (0, applyPatch_1.mutationSurface)(opts.model || '', opts.weak ? 'weak' : 'strong');
    if (surface === 'edit-write')
        names.delete('apply_patch');
    if (surface === 'patch-only') {
        names.delete('edit');
        names.delete('write');
    }
    if (names.has('search_history')) {
        let include = false;
        try {
            include = (0, stateDb_1.stateDbEnabled)() && (0, stateDb_1.sessionsInWorkspace)(opts.workspace) > 1;
        }
        catch {
            include = false;
        }
        if (!include)
            names.delete('search_history');
    }
    return [...names].sort();
}
//# sourceMappingURL=announcedTools.js.map