"use strict";
/**
 * Read codeforge.ai.settings.v1 from sibling VS Code profile state.vscdb files
 * (installed CodeForge vs vscode:dev) so servers can be unified on disk.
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
exports.readSettingsFromProfileDbs = readSettingsFromProfileDbs;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const STATE_FIELD = 'codeforge.ai.settings.v1';
const EXT_KEYS = ['kortexio.codeforge', 'kortexio.opencodeide-ai'];
function readSettingsFromProfileDbs(log) {
    const home = os.homedir();
    const appdata = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const candidates = [
        path.join(appdata, 'CodeForge', 'User', 'globalStorage', 'state.vscdb'),
        path.join(appdata, 'code-oss-dev', 'User', 'globalStorage', 'state.vscdb'),
        path.join(home, '.codeforge-shared', 'sharedStorage', 'state.vscdb'),
    ];
    const out = [];
    for (const db of candidates) {
        if (!fs.existsSync(db))
            continue;
        const state = readSettingsFromVscdb(db, log);
        if (state?.servers?.length) {
            log?.(`[settings-import] ${db}: ${state.servers.length} server(s)`);
            out.push(state);
        }
    }
    return Promise.resolve(out);
}
function readSettingsFromVscdb(dbPath, log) {
    // Prefer Node's experimental node:sqlite when available (Electron/Node 22+).
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires -- optional runtime dependency
        const sqlite = require('node:sqlite');
        const tmp = path.join(os.tmpdir(), `cf-settings-${Date.now()}.db`);
        fs.copyFileSync(dbPath, tmp);
        try {
            const db = new sqlite.DatabaseSync(tmp, { readOnly: true });
            for (const ext of EXT_KEYS) {
                const row = db.prepare('SELECT value FROM ItemTable WHERE key = ?').get(ext);
                const state = parseExtensionBlob(row?.value);
                if (state?.servers?.length) {
                    db.close();
                    return state;
                }
            }
            db.close();
        }
        finally {
            try {
                fs.unlinkSync(tmp);
            }
            catch {
                /* ignore */
            }
        }
    }
    catch (err) {
        log?.(`[settings-import] node:sqlite unavailable (${err instanceof Error ? err.message : String(err)}); trying python`);
    }
    return readSettingsViaPython(dbPath, log);
}
function parseExtensionBlob(raw) {
    if (!raw)
        return undefined;
    try {
        const data = JSON.parse(raw);
        const field = data[STATE_FIELD];
        const inner = typeof field === 'string'
            ? JSON.parse(field)
            : field;
        if (inner && Array.isArray(inner.servers)) {
            return inner;
        }
    }
    catch {
        /* ignore */
    }
    return undefined;
}
function readSettingsViaPython(dbPath, log) {
    const script = `
import json, shutil, sqlite3, sys, tempfile, os
db=sys.argv[1]
tmp=os.path.join(tempfile.gettempdir(), "cf-imp-"+str(os.getpid())+".db")
shutil.copy2(db, tmp)
con=sqlite3.connect(tmp)
cur=con.cursor()
for ext in ${JSON.stringify(EXT_KEYS)}:
    row=cur.execute("SELECT value FROM ItemTable WHERE key=?", (ext,)).fetchone()
    if not row: continue
    data=json.loads(row[0])
    field=data.get(${JSON.stringify(STATE_FIELD)})
    if isinstance(field, str):
        field=json.loads(field)
    if isinstance(field, dict) and isinstance(field.get("servers"), list):
        print(json.dumps(field))
        break
con.close()
os.unlink(tmp)
`;
    try {
        const r = (0, child_process_1.spawnSync)('python', ['-c', script, dbPath], {
            encoding: 'utf8',
            windowsHide: true,
            timeout: 15_000,
        });
        if (r.status !== 0) {
            log?.(`[settings-import] python exit ${r.status}: ${(r.stderr || '').slice(0, 160)}`);
            return undefined;
        }
        const text = (r.stdout || '').trim();
        if (!text)
            return undefined;
        const parsed = JSON.parse(text);
        return Array.isArray(parsed.servers) ? parsed : undefined;
    }
    catch (err) {
        log?.(`[settings-import] python failed: ${err instanceof Error ? err.message : String(err)}`);
        return undefined;
    }
}
//# sourceMappingURL=settingsProfileImport.js.map