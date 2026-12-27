/**
 * Artifacts store — large tool/LLM outputs on disk with prompt handles.
 */
export interface ArtifactMeta {
    id: string;
    name: string;
    type: string;
    path: string;
    bytes: number;
    createdAt: string;
    sessionId?: string;
}
export declare class ArtifactStore {
    private index;
    private loaded;
    private ensureLoaded;
    private persistIndex;
    create(type: string, name: string, content: string | Buffer, sessionId?: string): Promise<ArtifactMeta>;
    /**
     * If content exceeds maxChars, persist full body and return excerpt + handle for the prompt.
     */
    maybeSpill(content: string, opts: {
        maxChars: number;
        name: string;
        type?: string;
        sessionId?: string;
    }): Promise<{
        text: string;
        artifact?: ArtifactMeta;
    }>;
    read(id: string): Promise<string | undefined>;
    list(sessionId?: string): ArtifactMeta[];
}
export declare function getArtifactStore(): ArtifactStore;
