/**
 * Tool names the Node harness announces for a mode / groups / weak profile.
 * Used by parity tests so Python and .NET can match this list.
 */
export declare function catalogToolNames(): string[];
export declare function announcedToolNames(opts: {
    mode: string;
    workspace?: string;
    weak: boolean;
    toolGroups?: string[];
    mcpAvailable?: boolean;
    chatSession?: boolean;
    model?: string;
}): string[];
