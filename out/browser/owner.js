"use strict";
/**
 * One run drives the browser page at a time. While a browser tool call of one run is in flight,
 * a call from another run gets an error result instead of driving the same page underneath it.
 * Calls without a session id (headless, bench) take no lock.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.BROWSER_BUSY_RESULT = void 0;
exports.withBrowserOwner = withBrowserOwner;
exports.browserOwner = browserOwner;
let owner;
let inFlight = 0;
exports.BROWSER_BUSY_RESULT = 'Error: the browser is in use by another session right now. Retry this call when that call has finished.';
async function withBrowserOwner(sessionId, run) {
    if (!sessionId)
        return run();
    if (owner && owner !== sessionId)
        return exports.BROWSER_BUSY_RESULT;
    owner = sessionId;
    inFlight += 1;
    try {
        return await run();
    }
    finally {
        inFlight -= 1;
        if (inFlight === 0)
            owner = undefined;
    }
}
/** Session id that holds the browser right now (tests and diagnostics). */
function browserOwner() {
    return owner;
}
//# sourceMappingURL=owner.js.map