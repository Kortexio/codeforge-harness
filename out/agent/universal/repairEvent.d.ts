/**
 * Flattens the two internal repair-outcome shapes (`families/registry.ts`'s `FamilyRepairEvent`
 * and `schemaRepair.ts`'s `SchemaRepairResult`) into the single `{ family; rule; tool; outcome }`
 * shape the harness's telemetry stream expects. Wired into `@msf/plugin-agent`'s `agentRun.ts`
 * (Fase 2's `a-telemetry`): flattened here, emitted there as `AgentRunEvent`'s `harness.repair`.
 */
import type { FamilyRepairEvent } from './families/types';
import type { SchemaRepairResult } from './schemaRepair';
export interface RepairEvent {
    family: string;
    rule: string;
    tool: string;
    outcome: 'recovered' | 'stripped' | 'failed';
}
/** One event per tool name recovered (or not) by a family-grammar match for this turn. */
export declare function repairEventsFromFamilyMatch(event: FamilyRepairEvent, toolNames: readonly string[]): RepairEvent[];
/** One event per Ajv repair rule that fired while validating a single tool call's arguments. */
export declare function repairEventsFromSchemaRepair(result: SchemaRepairResult, family: string | undefined): RepairEvent[];
