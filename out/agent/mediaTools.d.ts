/**
 * generate_image + canvas_write (lightweight Canvas stand-in).
 * Voice is not implemented — tool returns guidance.
 */
export declare function generateImage(opts: {
    workspaceRoot?: string;
    prompt: string;
    filename?: string;
    /** Optional OpenAI-compatible images endpoint + key */
    apiBaseUrl?: string;
    apiKey?: string;
}): Promise<string>;
export declare function canvasWrite(opts: {
    workspaceRoot?: string;
    id: string;
    title: string;
    content: string;
    format?: 'md' | 'html';
}): Promise<string>;
export declare function voiceStatus(): string;
