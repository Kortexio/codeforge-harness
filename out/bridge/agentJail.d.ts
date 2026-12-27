/**
 * Hard filesystem limit for an agent whose workspace is a tenant folder.
 * Allow-all and outside-workspace settings do not open paths outside this root.
 */
export declare function setAgentRoot(root: string | undefined): void;
export declare function getAgentRootOverride(): string | undefined;
export declare function resolveAgentAbsolute(jailRoot: string, filePath: string): string;
export declare function isInsideAgentJail(jailRoot: string, absPath: string): boolean;
/** MCP SERVER.md and tool JSON live under the CodeForge home, outside the tenant. Reads are allowed. */
export declare function mcpDescriptorsRoot(): string;
export declare function isReadableAgentPath(jailRoot: string, absPath: string): boolean;
export declare function assertInsideAgentJail(jailRoot: string | undefined, filePath: string): void;
export declare function assertReadableAgentPath(jailRoot: string | undefined, filePath: string): void;
/** Refuse a shell command that names a parent escape or an absolute path outside the jail. */
export declare function shellJailRefusal(command: string, jailRoot: string | undefined): string | undefined;
