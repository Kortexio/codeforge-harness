/**
 * Resolve @mentions in a chat turn. Instruction-only mentions do not become attachments.
 */
export type MentionKind = 'codebase' | 'web' | 'note' | 'file';
export interface ResolvedMention {
    kind: MentionKind;
    text: string;
    instruction?: string;
}
export declare function parseMentions(text: string): ResolvedMention[];
export declare function mentionIsInstructionOnly(kind: MentionKind): boolean;
