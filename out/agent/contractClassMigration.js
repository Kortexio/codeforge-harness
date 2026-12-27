"use strict";
/**
 * One-shot migration from the legacy global weakModelMode setting
 * onto per-model ModelProfile.contractClass.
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
exports.migrateWeakModelModeToContractClass = migrateWeakModelModeToContractClass;
const fs = __importStar(require("fs"));
const agentPrefs_1 = require("../settings/agentPrefs");
const modelProfile_1 = require("./modelProfile");
const weakModelProfile_1 = require("./weakModelProfile");
const MIGRATED_KEY = 'codeforge.contractClass.migratedFromWeakMode';
/**
 * If the legacy setting was on/force, stamp contractClass: weak on existing profiles
 * that do not already have an explicit choice. off/auto leaves profiles as auto.
 * Runs once per machine (globalState flag).
 */
function migrateWeakModelModeToContractClass(context, servers) {
    if (context.globalState.get(MIGRATED_KEY))
        return;
    const raw = (0, agentPrefs_1.readAiPref)('weakModelMode', 'off');
    const choice = (0, weakModelProfile_1.legacyWeakModeToContractClass)(raw);
    if (choice === 'weak') {
        for (const server of servers) {
            for (const model of server.models || []) {
                const fp = (0, modelProfile_1.profileFilePath)(server.id, model);
                if (!fs.existsSync(fp))
                    continue;
                const profile = (0, modelProfile_1.loadModelProfile)(server.id, model, {
                    createIfMissing: false,
                    applyHysteresis: false,
                });
                if (profile.contractClass !== undefined && profile.contractClass !== null) {
                    continue;
                }
                profile.contractClass = 'weak';
                (0, modelProfile_1.saveModelProfile)(profile);
            }
        }
    }
    void context.globalState.update(MIGRATED_KEY, true);
}
//# sourceMappingURL=contractClassMigration.js.map