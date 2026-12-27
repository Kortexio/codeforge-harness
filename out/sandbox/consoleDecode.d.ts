/**
 * Decode console stdout/stderr buffers. Prefer UTF-8; when the buffer is not
 * valid UTF-8 (typical OEM/CP850 cmd.exe on Windows), decode as CP850 so
 * localized messages stay readable for the model and for commandNotFound.
 */
/** Decode a console chunk for the agent sandbox. */
export declare function decodeConsoleBuffer(buf: Buffer): string;
