/**
 * Pure apply_patch parser/applier (Cursor / OpenAI-style *** Begin Patch).
 * gpt-* (non-OSS, non-gpt-4) stay patch-only. Strong non-gpt may expose patch
 * alongside edit/write. Weak non-gpt keep edit/write only.
 */
import type { ContractClass } from './modelProfile';
export type PatchHunk = {
    type: 'add';
    path: string;
    contents: string;
} | {
    type: 'delete';
    path: string;
} | {
    type: 'update';
    path: string;
    chunks: PatchChunk[];
    movePath?: string;
};
export type PatchChunk = {
    /** Context / change lines without the leading ' ' / '+' / '-' (stored with markers). */
    lines: string[];
};
export type ApplyPatchResult = {
    ok: true;
    path: string;
    text: string;
    kind: 'add' | 'update' | 'delete';
} | {
    ok: false;
    error: string;
};
/** Which mutate tools the model sees for this run. */
export type MutationSurface = 'patch-only' | 'edit-write' | 'edit-write-patch';
export declare function modelUsesApplyPatch(modelId: string): boolean;
/**
 * Tool surface for mutations.
 * gpt family → patch-only. Strong non-gpt → edit+write+patch. Weak → edit+write.
 * Smoke that decides class must forceMutationSurface 'edit-write' so Qwen is not scored on apply_patch.
 */
export declare function mutationSurface(modelId: string, contractClass: ContractClass): MutationSurface;
/** Parse patch text into hunks. Throws / returns error string on failure. */
export declare function parsePatch(patchText: string): {
    ok: true;
    hunks: PatchHunk[];
} | {
    ok: false;
    error: string;
};
/** Update and delete hunks must have been read this turn. New files (add) do not. */
export declare function pathsRequiringRead(hunks: PatchHunk[]): string[];
/** Apply a single update hunk to existing file text. */
export declare function applyUpdateToText(fileText: string, chunks: PatchChunk[]): {
    ok: true;
    text: string;
} | {
    ok: false;
    error: string;
};
export declare function applyPatchHunk(hunk: PatchHunk, readExisting: (path: string) => string | undefined): ApplyPatchResult;
