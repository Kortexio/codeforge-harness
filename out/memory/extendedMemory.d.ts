/**
 * Extended memory — durable lessons learned from tool failures (esp. shell on Windows).
 * Persists per workspace under .CodeForge/memory/lessons.json (or ~/.CodeForge/ai/memory/{hash}/).
 */
export type LessonKind = 'shell' | 'tool' | 'platform';
export interface MemoryLesson {
    /** Stable id, e.g. shell.unix-tail */
    id: string;
    kind: LessonKind;
    /** Short human label */
    title: string;
    /** What to avoid / what went wrong */
    pattern: string;
    /** What to do instead */
    advice: string;
    hits: number;
    lastSeen: string;
    /** Optional regex source for matching future commands (string form) */
    match?: string;
    /** Situation shape for transfer (normalized command/error, no case facts). */
    cue?: string;
    /** Commands that produced this lesson. */
    evidence?: string[];
    /** Normalized command signature for success-unlearn. */
    commandSignature?: string;
    /** Inactive when match quality is too weak (kept on disk). */
    inactive?: boolean;
    /** What cleared this lesson after a later success. */
    resolution?: string;
}
export declare function lessonDecayScore(lesson: MemoryLesson, now?: number): number;
export declare function getExtendedLessons(workspaceFolder?: string): Promise<MemoryLesson[]>;
export declare function recordLesson(workspaceFolder: string | undefined, lesson: Omit<MemoryLesson, 'hits' | 'lastSeen'> & {
    hits?: number;
}): Promise<MemoryLesson>;
export interface ShellLessonResult {
    lesson: MemoryLesson;
    /** Extra advice to append to tool output */
    adviceBlock: string;
    /** Treat as cmd-unix noise (not a real implementation failure) */
    isCmdNoise: boolean;
}
/** Failing test runs should not produce a "do not run again" lesson. */
export declare function isRedTestFailure(command: string, output: string): boolean;
/** A collected suite with failing assertions — not a runner that failed to load. */
export declare function isOrdinaryRedSuite(command: string, output: string): boolean;
export declare function learnFromShellFailure(workspaceFolder: string | undefined, command: string, output: string): Promise<ShellLessonResult | null>;
/** Success of the same command signature removes the matching lesson. */
export declare function learnFromShellSuccess(workspaceFolder: string | undefined, command: string): Promise<MemoryLesson | null>;
export declare function normalizeCommandSignature(command: string): string;
/** Build a lesson from the failure text. Same error signature → same id. */
export declare function lessonFromFailure(command: string, output: string): Omit<MemoryLesson, 'hits' | 'lastSeen'>;
/** @deprecated Use lessonFromFailure. Kept so older callers still compile. */
export declare function classifyShellFailure(command: string, output: string): Omit<MemoryLesson, 'hits' | 'lastSeen'> | null;
export declare function formatLessonsForPrompt(lessons: MemoryLesson[], max?: number): string;
/** One lesson as a context item (no heading). */
export declare function formatLessonItem(lesson: MemoryLesson): string;
/** Lessons already learned whose stored pattern appears in this text. */
export declare function lessonsForText(lessons: MemoryLesson[], text: string, max?: number): MemoryLesson[];
/** Match lessons against a command about to run (preferred over task text). */
export declare function lessonsForCommand(lessons: MemoryLesson[], command: string, max?: number): MemoryLesson[];
/** Shell rejected the invocation itself (missing program, Unix pipe). Real program failures stay visible. */
export declare function isShellNoiseFailure(command: string, output: string): boolean;
export declare function resetLessonsCacheForTests(): void;
