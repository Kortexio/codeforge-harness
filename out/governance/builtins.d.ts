/**
 * Default skills / rules / policies / guardrails for CodeForge Agent.
 *
 * Tone: neutral instructions that agree with the system prompt and the tool descriptions.
 * Anything the IDE enforces lives in code (oracle, gates), not here.
 */
import { GovernanceState, SkillItem, RuleItem, PolicyItem, GuardrailItem } from './types';
export declare function builtinSkills(): SkillItem[];
export declare function builtinRules(): RuleItem[];
export declare function builtinPolicies(): PolicyItem[];
export declare function builtinGuardrails(): GuardrailItem[];
export declare function builtinGovernanceState(): GovernanceState;
