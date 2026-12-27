"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTrace = exports.initTrace = exports.TraceService = void 0;
/**
 * Re-export disk-backed TraceService (kept for stable import paths).
 */
var traceService_1 = require("../storage/traceService");
Object.defineProperty(exports, "TraceService", { enumerable: true, get: function () { return traceService_1.TraceService; } });
Object.defineProperty(exports, "initTrace", { enumerable: true, get: function () { return traceService_1.initTrace; } });
Object.defineProperty(exports, "getTrace", { enumerable: true, get: function () { return traceService_1.getTrace; } });
//# sourceMappingURL=traceService.js.map