/**
 * What the agent actually applies: governance items plus disk skills/rules and MCP servers.
 * Disk skills and rules can be edited and disabled. A disk skill body enters the prompt only when the agent calls `skill`.
 */
import type { GovernanceState } from '../governance/types';
import type { McpServerConfig } from './aiSettingsStore';
import type { RuleDoc, SkillDoc } from '../skills/skillsRulesLoader';
export type AppliedOrigin = 'governance' | 'extension' | 'user' | 'workspace';
export type AppliedDelivery = 'prompt' | 'skill-tool' | 'loop';
export interface AppliedSkill {
    id: string;
    title: string;
    origin: AppliedOrigin;
    delivery: AppliedDelivery;
    enabled: boolean;
    toggle: boolean;
}
export interface AppliedRule {
    id: string;
    title: string;
    origin: AppliedOrigin;
    delivery: AppliedDelivery;
    enabled: boolean;
    alwaysApply: boolean;
    toggle: boolean;
}
export interface AppliedPolicy {
    id: string;
    title: string;
    enabled: boolean;
    effect: string;
}
export interface AppliedGuardrail {
    id: string;
    title: string;
    gateId: string;
    enabled: boolean;
    effect: string;
}
export interface AppliedMcp {
    id: string;
    name: string;
    enabled: boolean;
    transport: string;
}
export interface AppliedCatalog {
    skills: AppliedSkill[];
    rules: AppliedRule[];
    policies: AppliedPolicy[];
    guardrails: AppliedGuardrail[];
    mcp: AppliedMcp[];
}
export declare function buildAppliedCatalog(input: {
    governance: GovernanceState;
    diskSkills: SkillDoc[];
    diskRules: RuleDoc[];
    mcpServers: McpServerConfig[];
}): AppliedCatalog;
export declare function formatAlwaysApplyDiskRules(rules: RuleDoc[], charBudget?: number): string;
