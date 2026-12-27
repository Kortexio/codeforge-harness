/**
 * Local CodeForge automations in ~/.CodeForge/automations/*.json
 */
export interface AutomationRecord {
    id: string;
    schedule: string;
    workspace: string;
    task: string;
    enabled: boolean;
    lastRunAt?: string;
}
export declare function parseScheduleMs(schedule: string): number | undefined;
export declare function isAutomationDue(record: AutomationRecord, now?: number): boolean;
export declare function listAutomations(dir?: string): AutomationRecord[];
export declare function writeAutomation(record: AutomationRecord, dir?: string): string;
export declare function markAutomationRun(id: string, at?: string, dir?: string): void;
