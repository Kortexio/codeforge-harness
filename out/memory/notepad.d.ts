/**
 * Local notepad memories under {workspace}/.CodeForge/memory/notepad.json.
 * Injected via @note mentions — no cloud sync.
 */
export type NotepadNote = {
    id: string;
    title: string;
    body: string;
    updatedAt: string;
};
export declare function listNotes(workspaceFolder?: string): Promise<NotepadNote[]>;
export declare function getNote(idOrTitle: string, workspaceFolder?: string): Promise<NotepadNote | undefined>;
export declare function upsertNote(input: {
    id?: string;
    title: string;
    body: string;
}, workspaceFolder?: string): Promise<NotepadNote>;
export declare function deleteNote(id: string, workspaceFolder?: string): Promise<boolean>;
/** Pure: format note body for agent context. */
export declare function formatNoteForContext(note: NotepadNote): string;
export declare function slugify(title: string): string;
