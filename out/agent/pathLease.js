"use strict";
/**
 * One writer per absolute path across runs. The first run that writes a path holds it until the
 * run ends; another run that writes it gets a tool error instead of overwriting the other run's
 * work. Sub-runs carry their parent's owner, so they never conflict with the parent.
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
exports.setLeaseOwnerTitle = setLeaseOwnerTitle;
exports.leaseParentOwner = leaseParentOwner;
exports.claimPath = claimPath;
exports.releasePathLeases = releasePathLeases;
exports.pathLeaseOwner = pathLeaseOwner;
exports.leasedRecorder = leasedRecorder;
exports.resetPathLeasesForTests = resetPathLeasesForTests;
const path = __importStar(require("path"));
const leases = new Map();
const titles = new Map();
function keyFor(absPath) {
    const resolved = path.resolve(absPath);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}
/** Name shown in the conflict error (the session title); the owner id is used when unset. */
function setLeaseOwnerTitle(owner, title) {
    titles.set(owner, title);
}
/** A child owner is `${parent}/sub-${n}`. The child may write a path the parent already holds. */
function leaseParentOwner(owner) {
    const cut = owner.lastIndexOf('/sub-');
    if (cut <= 0)
        return undefined;
    return owner.slice(0, cut);
}
function leaseAllows(held, requester) {
    if (held === requester)
        return true;
    return leaseParentOwner(requester) === held;
}
/** Takes the path for `owner`. Throws when another owner holds it; the owner keeps it otherwise. */
function claimPath(absPath, owner) {
    const key = keyFor(absPath);
    const held = leases.get(key);
    if (held && !leaseAllows(held.owner, owner)) {
        throw new Error(`path is being edited by session ${titles.get(held.owner) ?? held.owner}`);
    }
    leases.set(key, { owner });
}
/** Drops every path `owner` holds. Call when the run ends. Returns how many were released. */
function releasePathLeases(owner) {
    let released = 0;
    for (const [key, lease] of leases) {
        if (lease.owner !== owner)
            continue;
        leases.delete(key);
        released += 1;
    }
    return released;
}
function pathLeaseOwner(absPath) {
    return leases.get(keyFor(absPath))?.owner;
}
/**
 * A recorder that claims each written path for `owner` before the journal captures it. A refused
 * claim throws before anything is captured or written, so the tool call fails cleanly.
 */
function leasedRecorder(base, owner) {
    return {
        recordBeforeWrite: async (filePath, readRaw, opts) => {
            claimPath(filePath, owner);
            await base.recordBeforeWrite(filePath, readRaw, opts);
        },
        rememberWritten: (filePath, content) => base.rememberWritten(filePath, content),
    };
}
/** Drops all leases and titles (tests only). */
function resetPathLeasesForTests() {
    leases.clear();
    titles.clear();
}
//# sourceMappingURL=pathLease.js.map