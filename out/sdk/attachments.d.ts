/**
 * SDK attachments — files, images, and URLs for a chat turn. No vscode.
 */
export type AttachmentKind = 'text' | 'image' | 'uri';
export interface PendingAttachment {
    id: string;
    kind: AttachmentKind;
    label: string;
    path?: string;
    text?: string;
    dataUrl?: string;
    mime?: string;
    url?: string;
    onDisk?: boolean;
    directory?: boolean;
}
export interface AttachmentChip {
    label: string;
    path?: string;
    kind: AttachmentKind;
}
export declare function attachmentFromPath(workspace: string, inputPath: string): PendingAttachment;
export declare function attachmentFromHttpUrl(url: string): PendingAttachment;
export declare function buildAttachmentPayload(attachments: PendingAttachment[]): {
    textBlock: string;
    images: Array<{
        mime: string;
        dataUrl: string;
        label: string;
    }>;
    chips: AttachmentChip[];
};
export declare function composeUserTurn(task: string, attachments: PendingAttachment[]): {
    bubble: string;
    llmContent: string;
    agentTask: string;
    images: Array<{
        mime: string;
        dataUrl: string;
        label: string;
    }>;
    chips: AttachmentChip[];
};
