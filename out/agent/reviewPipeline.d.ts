/**
 * Bug-hunt pipeline: deterministic signals → readonly sub-run per file → confirmed BUGS.md.
 */
import { type AgentLoopOptions } from './agentLoop';
export interface ReviewOptions {
    forced?: boolean;
    /** Report file relative to the root. */
    reportPath?: string;
    /** Cap confirmed findings (fresh review uses 5). */
    maxFindings?: number;
    /** When false, return findings without writing a report file. */
    writeReport?: boolean;
}
/** Only when forced (/review): harness no longer auto-starts review from model size. */
export declare function runReviewPipeline(opts: AgentLoopOptions, o?: ReviewOptions): Promise<string | undefined>;
