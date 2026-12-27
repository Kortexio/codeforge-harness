/**
 * Persist Settings edits for skills and rules loaded from disk.
 * Writes the source file. A disabled item stays on disk with enabled: false.
 */
export interface DiskSkillPatch {
    title: string;
    description: string;
    triggers: string[];
    content: string;
    enabled: boolean;
}
export interface DiskRulePatch {
    title: string;
    description: string;
    alwaysApply: boolean;
    globs: string[];
    content: string;
    enabled: boolean;
}
export declare function writeDiskSkill(filePath: string, patch: DiskSkillPatch): Promise<void>;
export declare function writeDiskRule(filePath: string, patch: DiskRulePatch): Promise<void>;
