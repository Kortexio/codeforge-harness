/**
 * Unified skill catalog + body lookup for the on-demand `skill` tool.
 */
export interface SkillCatalogEntry {
    id: string;
    title: string;
    description: string;
}
/** Catalog lines for the skill tool description (id/title/description only). */
export declare function listSkillCatalog(): SkillCatalogEntry[];
export declare function formatSkillCatalogForTool(maxChars?: number): string;
/** Resolve skill body by id or title (governance first, then disk). */
export declare function resolveSkillBody(name: string): {
    title: string;
    body: string;
} | null;
/** Forced skill bodies for lean system (weak harness, razor, mode hints). */
export declare function buildForcedSkillSection(forceSkillIds: string[]): string;
