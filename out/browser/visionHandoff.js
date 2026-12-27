"use strict";
/** One pending screenshot data-URL for the next model message. Not written to the wiki. */
Object.defineProperty(exports, "__esModule", { value: true });
exports.setPendingVision = setPendingVision;
exports.consumePendingVision = consumePendingVision;
let pending;
function setPendingVision(dataUrl) {
    pending = dataUrl;
}
function consumePendingVision() {
    const shot = pending;
    pending = undefined;
    return shot;
}
//# sourceMappingURL=visionHandoff.js.map