/**
 * Karpathy-style experiment loop: locked score paths, round log, method coach.
 * Pure path/lock helpers are unit-testable without vscode.
 */
export declare const CHECKS_LOCK_REL = ".CodeForge/loop/checks.lock";
export declare const ORACLE_JSON_REL = ".CodeForge/oracle.json";
export declare const RESULTS_JSONL_REL = ".CodeForge/loop/results.jsonl";
export declare const HOW_TO_WORK_REL = ".CodeForge/skills/how-to-work/SKILL.md";
export declare const HABITS_REL = ".CodeForge/loop/habits.json";
export declare const MAX_ACTIVE_HABITS = 5;
export declare const HABIT_MAX_CHARS = 300;
export declare const HABIT_PROBATION_FEATURES = 3;
export interface ChecksLock {
    paths: string[];
    /** Feature task that produced this lock (optional metadata). */
    feature?: string;
    lockedAt?: string;
}
export interface RoundResult {
    kept: boolean;
    feature?: string;
    commands?: string[];
    failedTests?: string[];
    errors?: string[];
    files?: string[];
    at: string;
}
export declare function normalizeRelPath(p: string): string;
export declare function parseChecksLock(text: string): ChecksLock | undefined;
/**
 * Paths written in plan that become the score for this feature.
 * Excludes the lock file and the results log themselves.
 */
export declare function isLockableCheckPath(relPath: string): boolean;
/** Deduped lockable paths from files written during a plan turn. */
export declare function collectLockablePaths(written: string[]): string[];
export declare function formatChecksLock(lock: ChecksLock): string;
/** Write `.CodeForge/loop/checks.lock` for the current feature (auto-approve). */
export declare function writeChecksLock(workspaceRoot: string | undefined, paths: string[], opts?: {
    feature?: string;
}): Promise<ChecksLock | undefined>;
/** Always-locked score files plus paths listed in the lock. */
export declare function lockedScorePaths(lock: ChecksLock): string[];
export declare function isLockedScorePath(relPath: string, locked: string[]): boolean;
/** Paths a mutating tool would touch. */
export declare function pathsTouchedByTool(tool: string, args: Record<string, unknown>): string[];
/** True when a shell command mentions a locked relative path (slash or backslash). */
export declare function shellMentionsLockedPath(command: string, locked: string[]): boolean;
export declare function isHowToWorkPath(relPath: string): boolean;
/** Plan may draft checks / lock / oracle before and after approval. */
export declare function planMayWritePath(relPath: string, locked: string[]): boolean;
/**
 * Deny message when build tries to edit the score, or coach leaves how-to-work,
 * or plan writes outside the check surface.
 */
export declare function denyExperimentMutation(tool: string, args: Record<string, unknown>, opts: {
    experimentActive: boolean;
    planMode?: boolean;
    coachMode?: boolean;
    locked: string[];
}): string | null;
export declare function formatRoundResultLine(r: RoundResult): string;
export declare function parseRoundResults(text: string): RoundResult[];
export type HabitStatus = 'probation' | 'kept' | 'removed';
export type Habit = {
    id: string;
    cue: string;
    habit: string;
    evidence: string[];
    confidence: string;
    status: HabitStatus;
    featureKey: string;
    baselineUndoRate: number;
    featuresSeen: number;
    at: string;
};
export type HabitsFile = {
    version: 1;
    habits: Habit[];
    coachedFeatures: string[];
};
export declare function emptyHabitsFile(): HabitsFile;
export declare function parseHabitsFile(text: string): HabitsFile;
export declare function featureKeyFromLock(lock: ChecksLock): string;
export declare function undoRate(rounds: RoundResult[], feature?: string): number;
/** Coach runs at most once per feature key, and only when that feature had an undone round. */
export declare function shouldRunCoach(rounds: RoundResult[], opts?: {
    featureKey?: string;
    coachedFeatures?: string[];
}): boolean;
export declare function coachTaskPrompt(rounds: RoundResult[], feature: string): string;
export declare function parseCoachHabit(raw: string): {
    ok: true;
    habit: Omit<Habit, 'id' | 'status' | 'featureKey' | 'baselineUndoRate' | 'featuresSeen' | 'at'> | null;
} | {
    ok: false;
    error: string;
};
export declare function habitIsDuplicate(file: HabitsFile, cue: string, habit: string): boolean;
export declare function addHabitOnProbation(file: HabitsFile, draft: Omit<Habit, 'id' | 'status' | 'featureKey' | 'baselineUndoRate' | 'featuresSeen' | 'at'>, opts: {
    featureKey: string;
    baselineUndoRate: number;
    at?: string;
}): HabitsFile | {
    error: string;
};
export declare function readHabitsFile(workspaceRoot: string | undefined): Promise<HabitsFile>;
export declare function writeHabitsAndSkill(workspaceRoot: string | undefined, file: HabitsFile): Promise<void>;
/** Apply coach JSON: validate habit, advance probation, persist habits + SKILL.md. */
export declare function applyCoachReply(workspaceRoot: string | undefined, raw: string, rounds: RoundResult[], lock: ChecksLock | undefined): Promise<{
    summary: string;
    file: HabitsFile;
}>;
export declare function renderHowToWork(habits: Habit[]): string;
export declare function advanceHabitProbation(file: HabitsFile, rounds: RoundResult[], featureKey: string): HabitsFile;
export declare function experimentSystemHint(): string;
export declare function readChecksLock(workspaceRoot: string | undefined): Promise<ChecksLock | undefined>;
export declare function experimentActive(workspaceRoot: string | undefined): Promise<boolean>;
export declare function appendRoundResult(workspaceRoot: string | undefined, result: RoundResult): Promise<void>;
export declare function readRoundResults(workspaceRoot: string | undefined): Promise<RoundResult[]>;
