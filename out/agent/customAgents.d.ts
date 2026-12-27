/**
 * Custom subagents from .CodeForge/agents and ~/.CodeForge/agents.
 * Each file is markdown with YAML frontmatter: name, description.
 */
export interface CustomAgent {
    name: string;
    description: string;
    prompt: string;
    filePath: string;
}
export declare function loadCustomAgents(workspaceRoot?: string): Promise<CustomAgent[]>;
export declare function findCustomAgent(mode: string, workspaceRoot?: string): Promise<CustomAgent | undefined>;
export declare function homeAgentsDir(): string;
