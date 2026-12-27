/**
 * Load Skills and Rules from disk (.CodeForge / ~/.CodeForge / resources).
 * Supports Cursor-like .mdc / .md with YAML frontmatter (globs, alwaysApply, paths).
 */
export interface SkillDoc {
    id: string;
    scope: 'global' | 'workspace' | 'folder' | 'extension' | 'system' | 'user';
    title: string;
    content: string;
    triggers: string[];
    description?: string;
    /** False when frontmatter sets enabled: false. Missing means enabled. */
    enabled?: boolean;
    /** Source file — offered to the model when only the description fits. */
    filePath?: string;
}
export interface RuleDoc {
    id: string;
    scope: 'system' | 'user' | 'workspace' | 'folder' | 'extension';
    title: string;
    content: string;
    description?: string;
    /** Glob patterns (minimatch-lite); empty = no path filter when alwaysApply. */
    globs: string[];
    alwaysApply: boolean;
    /** False when frontmatter sets enabled: false. Missing means enabled. */
    enabled?: boolean;
    filePath?: string;
}
export interface Disposable {
    dispose(): void;
}
export declare class SkillsRulesLoader {
    private skills;
    private rules;
    private extensionSkillDirs;
    private extensionRuleDirs;
    listSkills(): SkillDoc[];
    listRules(): RuleDoc[];
    registerSkillsDir(dir: string, _scope?: 'extension'): Disposable;
    registerRulesDir(dir: string, _scope?: 'extension'): Disposable;
    reload(extensionPath?: string): Promise<void>;
    matchingSkills(query: string): SkillDoc[];
    /** Cookbook lines (`- CS0246 …`) for the given error codes, from any loaded skill. */
    cookbookHints(codes: string[]): string[];
    /** Rules that always apply, or match any of the given relative/absolute paths. */
    activeRules(filePaths?: string[]): RuleDoc[];
    buildPromptSection(task: string, filePaths?: string[], charBudget?: number, skillHints?: string[]): string;
    private loadDir;
    private loadSkillOrRuleFile;
}
/** Strip BOM and parse simple YAML frontmatter (inline + block lists). */
export declare function parseFrontmatter(raw: string): {
    meta: Record<string, unknown>;
    body: string;
};
export declare function parseGlobs(raw: unknown): string[];
/** Split CSV-like list respecting braces {a,b} and quotes. */
export declare function splitInlineList(raw: string): string[];
/**
 * Skills named by an agent mode: exact id, title, or trigger (case-insensitive).
 * Hints shorter than 2 characters are ignored.
 */
export declare function skillsMatchingHints<T extends {
    id: string;
    title: string;
    triggers?: string[];
}>(skills: T[], hints: string[]): T[];
/** Skills whose title or an explicit trigger appears in the request as a whole word/phrase. */
export declare function matchSkills(skills: SkillDoc[], query: string): SkillDoc[];
/** `- CODE …` lines for the given codes (first match per code). */
export declare function cookbookLines(skills: SkillDoc[], codes: string[]): string[];
/**
 * Disk rules + skills for the prompt. Instruction blocks are never cut: each goes in whole,
 * or as its description plus the file to `read` for the full text, or is left out.
 */
export declare function buildDiskPromptSection(skills: SkillDoc[], rules: RuleDoc[], charBudget: number): string;
/** Minimal glob: **, *, ?, and {a,b} brace expansion. */
export declare function matchGlob(pattern: string, filePath: string): boolean;
export declare function expandBraces(glob: string): string[];
export declare function globToRegExp(glob: string): RegExp;
export declare function getSkillsRules(): SkillsRulesLoader;
