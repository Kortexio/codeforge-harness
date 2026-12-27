/**
 * Built-in slash commands for the headless chat SDK.
 */
export interface SlashCommand {
    name: string;
    description: string;
}
export declare const SLASH_COMMANDS: SlashCommand[];
export declare function listSlashCommands(): SlashCommand[];
export declare function formatSlashHelp(): string;
export declare function parseSlashInput(text: string): {
    command: string;
    args: string;
} | null;
