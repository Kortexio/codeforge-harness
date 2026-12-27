/**
 * Windows desktop control (virtual screen, all monitors).
 * Screenshots stay in the artifact store and the vision handoff — not the wiki.
 * Other platforms return Not run (no fake success).
 */
export declare function computerPlatformReason(): string | null;
export declare function computerScreenshot(sessionId?: string): Promise<string>;
export declare function computerMove(x: number, y: number): Promise<string>;
export declare const MOUSE_BUTTON_FLAGS: Record<string, {
    down: number;
    up: number;
}>;
export declare function computerClick(x: number, y: number, opts?: {
    button?: string;
    double?: boolean;
}): Promise<string>;
export declare function computerDrag(x1: number, y1: number, x2: number, y2: number, button?: string): Promise<string>;
export declare function computerType(text: string): Promise<string>;
/** Bare names (ENTER, a) get braces; tokens with modifiers (^c, %{F4}) pass through. */
export declare function sendKeysToken(key: string): string | null;
export declare function computerKey(key: string): Promise<string>;
/** "ctrl+shift+esc" → virtual-key codes in press order. */
export declare function parseHotkey(keys: string): number[] | {
    error: string;
};
export declare function computerHotkey(keys: string): Promise<string>;
export declare function computerScroll(dy: number): Promise<string>;
/** `score|x|y|width|height` from the matcher, as a tool result. */
export declare function formatFindImage(raw: string, minScore: number): string;
/** Match a template image against another image. Coordinates are origin + the match. */
export declare function matchImageFiles(screenPath: string, templatePath: string, originX?: number, originY?: number): Promise<string>;
/**
 * Find a template image on the Windows virtual screen.
 * A score under minScore (default 0.9) is "No match", not a click target.
 */
export declare function computerFindImage(templatePath: string, opts?: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    minScore?: number;
}): Promise<string>;
export interface OcrLine {
    text: string;
    x: number;
    y: number;
    width: number;
    height: number;
}
/** Lines whose text contains `find` (case-insensitive), with a click point at the center. */
export declare function findOcrLines(lines: OcrLine[], find: string): Array<OcrLine & {
    cx: number;
    cy: number;
}>;
/**
 * OCR a screen region with Windows.Media.Ocr (the OCR languages installed in Windows).
 * Coordinates in the result are virtual-screen pixels, ready for computer_click.
 */
export declare function computerOcr(opts: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    find?: string;
}): Promise<string>;
