/**
 * Append-only transcript of a chat, one JSON line per event.
 * Lives under ~/.CodeForge/projects/<workspaceHash>/transcripts/ so the model
 * can read it after compaction without putting the file in the workspace.
 */
export type TranscriptEntry = {
    type: 'user';
    text: string;
    at: string;
} | {
    type: 'assistant';
    text: string;
    at: string;
} | {
    type: 'tool_call';
    name: string;
    arguments: Record<string, unknown>;
    at: string;
} | {
    type: 'tool_result';
    name: string;
    output: string;
    spill?: string;
    at: string;
} | {
    type: 'rewind';
    toMessageIndex: number;
    at: string;
} | {
    type: 'forked_from';
    path: string;
    at: string;
};
export declare function projectStoreDir(workspaceRoot: string): string;
export declare function transcriptsDir(workspaceRoot: string): string;
export declare function safeTranscriptId(sessionId: string): string;
export declare function transcriptPath(workspaceRoot: string, sessionId: string): string;
export declare function prepareTranscriptEntry(entry: TranscriptEntry): TranscriptEntry;
/** Append one event. Writes for the same file are serialized. */
export declare function appendTranscript(workspaceRoot: string | undefined, sessionId: string | undefined | null, entry: TranscriptEntry): Promise<void>;
export declare function removeTranscript(workspaceRoot: string | undefined, sessionId: string | undefined | null): Promise<void>;
/** Instruction block appended to a compaction summary. */
export declare function transcriptUsageBlock(filePath: string | undefined): string;
