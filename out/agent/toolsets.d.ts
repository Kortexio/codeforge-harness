/**
 * Tool surface helpers + phase detection.
 * Tool names for the LLM request are filtered via OpenCode-style permissions
 * (denied tools are omitted from the schemas sent to the model).
 * Pure — no vscode.
 */
import { type ToolPermissionProfile, PLAN_ALLOWED_TOOLS, ASK_ALLOWED_TOOLS, EXPLORE_ALLOWED_TOOLS } from './toolPermissions';
export { ASK_ALLOWED_TOOLS, EXPLORE_ALLOWED_TOOLS };
export type AgentPhase = 'explore' | 'implement' | 'fix' | 'review';
export { PLAN_ALLOWED_TOOLS };
/** A question about where the work stopped. Not a request to continue, analyze, or change code. */
export declare function isStatusQuestion(task: string): boolean;
export declare function isCodingTask(task: string): boolean;
export declare function isReviewTask(task: string): boolean;
/** Phase label for this turn (telemetry + tool profile). */
export declare function currentPhase(task: string, state: {
    buildRed: boolean;
}): AgentPhase;
export declare function profileForTurn(phase: AgentPhase, task: string, opts: {
    planMode?: boolean;
    coachMode?: boolean;
    askMode?: boolean;
    exploreOnly?: boolean;
}): ToolPermissionProfile;
/**
 * Tool names exposed to the model this round.
 * Denied tools (OpenCode-style) are omitted from the request schemas.
 */
export declare function toolNamesFor(phase: AgentPhase, task: string, opts: {
    weakProfile: boolean;
    allNames: string[];
    planMode?: boolean;
    coachMode?: boolean;
    askMode?: boolean;
    exploreOnly?: boolean;
    mcpAvailable?: boolean;
    exploreSubagent?: boolean;
    /** Resolved once at run start (config + mode). */
    toolGroups?: string[];
}): Set<string>;
/** Existing files above this size are changed with edit, not rewritten (weak profile). */
export declare const LARGE_FILE_LINES = 60;
/**
 * A write that keeps most of the old lines is a partial change disguised as a rewrite
 * (the risky kind: silently dropped code). A genuine rewrite shares few lines.
 */
export declare function isPartialRewrite(oldText: string, newText: string): boolean;
/** A read of a file named in the current build errors is part of fixing, not exploring. */
export declare function mentionsErrorFile(pathArg: string, errors: string[]): boolean;
export declare const DOTNET_ACTIONS: readonly ["new", "sln_add", "add_reference", "add_package", "build", "test"];
export type DotnetAction = (typeof DOTNET_ACTIONS)[number];
/**
 * Structured dotnet call → one command line. Returns an error string for invalid input
 * so the model gets a precise message instead of a failing shell.
 */
export declare function buildDotnetCommand(args: Record<string, unknown>): {
    command: string;
} | {
    error: string;
};
export declare const DOTNET_TOOL: {
    type: "function";
    function: {
        name: string;
        description: string;
        parameters: {
            type: string;
            properties: {
                action: {
                    type: string;
                    enum: ("test" | "build" | "new" | "sln_add" | "add_reference" | "add_package")[];
                };
                project: {
                    type: string;
                    description: string;
                };
                template: {
                    type: string;
                };
                name: {
                    type: string;
                };
                output: {
                    type: string;
                };
                framework: {
                    type: string;
                };
                solution: {
                    type: string;
                };
                reference: {
                    type: string;
                };
                package: {
                    type: string;
                };
                version: {
                    type: string;
                };
                filter: {
                    type: string;
                };
            };
            required: string[];
        };
    };
};
