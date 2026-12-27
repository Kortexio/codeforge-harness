/**
 * Ajv-based validate → repair → revalidate loop for tool-call arguments, modeled on
 * pi-tool-repair's rule set (github.com/monotykamary/pi-tool-repair, MIT). Complements
 * `toolCallNormalizer.ts` (which handles alias resolution and the Qwen leaked-parameter case)
 * rather than duplicating it: this module works directly off Ajv's error list against the
 * tool's *real* JSON Schema (not the small `JsonSchemaLike` shape), so it can repair nested
 * object/array properties too.
 *
 * Rules implemented: `dropNullOrUndefined`, `dropEmptyObjectPlaceholder`,
 * `parseJsonStringifiedArray`/object, `wrapBareStringAsArray`, `wrapRootStringAsObject`,
 * `coerceNumericString`, `recoverMangledToolName`, and anchor-bleed stripping (a leaked
 * regex-anchor `^…$` wrapping a plain string value, seen from Kimi/GLM/MiniMax).
 *
 * Compiled schemas are cached by a hash of the schema JSON (callers pass tool schemas fresh
 * per request; nothing here is persisted across requests).
 */
export type JsonSchemaObject = Record<string, unknown>;
export interface SchemaRepairInput {
    toolName: string;
    args: unknown;
    /** JSON Schema for the tool's parameters (the real schema sent to the provider, not a summary). */
    schema: JsonSchemaObject | undefined;
    /** Tool names actually offered this turn, for `recoverMangledToolName`. */
    activeToolNames: ReadonlySet<string>;
}
export interface SchemaRepairResult {
    /** Possibly corrected via `recoverMangledToolName` (fuzzy match against `activeToolNames`). */
    name: string;
    nameRecovered: boolean;
    args: Record<string, unknown>;
    valid: boolean;
    /** Ajv error messages still present after the repair loop, when `valid` is false. */
    errors?: string[];
    /** Which repair rules fired, for telemetry (`FamilyRepairEvent`-adjacent, but schema-level). */
    appliedRules: string[];
    notes: string[];
}
export declare function repairToolCallAgainstSchema(input: SchemaRepairInput): SchemaRepairResult;
