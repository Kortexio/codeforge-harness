"use strict";
/**
 * ~/.CodeForge/cli-config.json and the CLI status line.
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
exports.DEFAULT_CLI_CONFIG = void 0;
exports.readCliConfig = readCliConfig;
exports.writeCliConfig = writeCliConfig;
exports.formatStatusline = formatStatusline;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const paths_1 = require("../storage/paths");
exports.DEFAULT_CLI_CONFIG = {
    statusline: 'codeforge {model} {workspace}',
};
function readCliConfig(file = (0, paths_1.cliConfigFile)()) {
    try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        return {
            statusline: String(raw.statusline ?? exports.DEFAULT_CLI_CONFIG.statusline),
            model: raw.model ? String(raw.model) : undefined,
            serverId: raw.serverId ? String(raw.serverId) : undefined,
        };
    }
    catch {
        return { ...exports.DEFAULT_CLI_CONFIG };
    }
}
function writeCliConfig(config, file = (0, paths_1.cliConfigFile)()) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
}
function formatStatusline(template, vars) {
    return template
        .replace(/\{model\}/g, vars.model || '-')
        .replace(/\{workspace\}/g, vars.workspace || '-')
        .replace(/\{server\}/g, vars.server || '-')
        .replace(/\{home\}/g, (0, paths_1.homeRoot)());
}
//# sourceMappingURL=cliConfig.js.map