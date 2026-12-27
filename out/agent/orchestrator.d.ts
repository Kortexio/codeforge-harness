/**
 * Orchestrator: the plan is harness state, not model memory.
 * One item per card (dependency order) or per planned step; each item runs as a clean sub-run
 * and is accepted by the oracle. Pure — fs is injected, no vscode.
 */
export type PlanItemStatus = 'pending' | 'running' | 'done' | 'blocked';
export interface PlanItem {
    id: string;
    title: string;
    /** Card path relative to the workspace root (cards only). */
    source?: string;
    /** Acceptance: project oracle green, or the item's own criteria when there is no oracle. */
    acceptance: 'oracle' | 'checks';
    criteria?: string;
    dependsOn: string[];
    status: PlanItemStatus;
    attempts: number;
    summary?: string;
    lastError?: string;
}
export interface Plan {
    version: 1;
    task: string;
    origin: 'cards' | 'planned';
    createdAt: string;
    updatedAt: string;
    items: PlanItem[];
}
export interface CardDoc {
    id: string;
    path: string;
    content: string;
}
export interface OrchestratorFs {
    list(p: string): string[];
    readText(p: string): string | undefined;
    isDir(p: string): boolean;
}
export declare const PLAN_FILE = ".CodeForge/memory/plan.json";
export declare const MAX_ITEM_ATTEMPTS = 2;
/** `Depende de: C01, C02` / `Depends on: C01` → ['C01', 'C02']. */
export declare function parseDependsOn(md: string): string[];
export declare function cardTitle(md: string, id: string): string;
/** Cards in `docs/`, `docs/cards/` and the workspace root, named `C<n>...md`. */
export declare function findCards(root: string, fsx: OrchestratorFs): CardDoc[];
/** Topological order by "Depends on:"; ties and cycles fall back to card number. */
export declare function orderCards(cards: CardDoc[]): CardDoc[];
/** Cards named in the request (`C03`, `C01 a C05`, `C02-C04`, `docs/C01.md` to `docs/C05.md`); all cards when none are named. */
export declare function selectCards(task: string, cards: CardDoc[]): CardDoc[];
export declare function mentionsCards(task: string): boolean;
/**
 * Multi-card work should run as isolated sub-runs (one card per agent loop).
 * Forced = slash `/cards` / `/plan-run`. Auto = task mentions cards and ≥2 cards exist.
 */
export declare function shouldOrchestrateCards(task: string, cardCount: number, forced: boolean, autoMinCards?: number): boolean;
export declare function wantsNewApp(task: string): boolean;
export declare function planFromCards(task: string, cards: CardDoc[], hasOracle: boolean, now?: Date): Plan;
/** Items from the planning step: `{"items":[{"title","acceptance"}]}` or a bare array. */
export declare function parsePlanJson(text: string): Array<{
    title: string;
    criteria: string;
}> | undefined;
export declare function planFromItems(task: string, items: Array<{
    title: string;
    criteria: string;
}>, hasOracle: boolean, now?: Date): Plan;
export declare const PLANNING_PROMPT: (task: string) => string;
/** Next runnable item: pending, every dependency done. Undefined when finished or stuck. */
export declare function nextItem(plan: Plan): PlanItem | undefined;
export declare function summarizeReply(reply: string, maxLines?: number): string;
/** Clean-context prompt for one item: the card (whole), finished items, acceptance. */
export declare function itemPrompt(plan: Plan, item: PlanItem, opts: {
    cardContent?: string;
    conventionsPath?: string;
    oracleCommands?: string[];
}): string;
/** Item sub-run that ended without any successful edit/write/shell: the item is not done. */
export declare const NO_EFFECT_ITEM_ERROR = "The previous attempt replied without changing any file or running any command, so this item is not implemented yet. Implement it with tools (edit/write), then run the build/test.";
export interface ItemOutcome {
    ok: boolean;
    reply: string;
    blocked?: string;
    /** Oracle/verification text when not ok. */
    error?: string;
}
export interface RunPlanDeps {
    runItem(item: PlanItem, plan: Plan): Promise<ItemOutcome>;
    save(plan: Plan): void | Promise<void>;
    onUpdate?(plan: Plan): void;
    cancelled(): boolean;
    maxAttempts?: number;
}
/** Run items until done, blocked or cancelled. Stops at the first blocked item. */
export declare function runPlan(plan: Plan, deps: RunPlanDeps): Promise<Plan>;
/** User-facing progress summary — sounds like work done, not harness machinery. */
export declare function formatPlanReport(plan: Plan): string;
export declare function loadPlan(root: string): Plan | undefined;
export declare function savePlan(root: string, plan: Plan): void;
/** Resume an unfinished plan over the same items; blocked items get another try. */
export declare function resumablePlan(existing: Plan | undefined, fresh: Plan): Plan | undefined;
