/**
 * Registrable agent modes (P0-7) — e.g. "Zuora Workflow".
 */
export interface AgentModeDefinition {
    id: string;
    title: string;
    description?: string;
    /** Extra system prompt appended when this mode is active. */
    systemPrompt?: string;
    /** Tool namespaces to enable (undefined = all). */
    toolNamespaces?: string[];
    /** Skill ids / trigger hints preferred in this mode. */
    skillHints?: string[];
    /**
     * Optional tool groups on top of CORE in the Agent (build) profile.
     * Computer stays off unless listed. An empty list on Agent build
     * still adds `browser` and `web` (see agentToolGroups). Ask, Explore, and Plan do not.
     */
    toolGroups?: string[];
}
export interface Disposable {
    dispose(): void;
}
export declare class AgentModeRegistry {
    private readonly modes;
    private activeId;
    register(mode: AgentModeDefinition): Disposable;
    /** `null` clears the active mode. Unknown ids throw. */
    activate(id: string | null): AgentModeDefinition | undefined;
    active(): AgentModeDefinition | undefined;
    list(): AgentModeDefinition[];
    get(id: string): AgentModeDefinition | undefined;
}
export declare function getAgentModeRegistry(): AgentModeRegistry;
export declare function setAgentModeRegistryForTests(registry: AgentModeRegistry | undefined): void;
/**
 * Extension tools with a namespace are hidden unless that namespace is listed.
 * Tools with no namespace stay available. `undefined` namespaces means every tool.
 */
export declare function toolVisibleInMode(tool: {
    namespace?: string;
}, mode: AgentModeDefinition | undefined): boolean;
