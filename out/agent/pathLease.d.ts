/**
 * One writer per absolute path across runs. The first run that writes a path holds it until the
 * run ends; another run that writes it gets a tool error instead of overwriting the other run's
 * work. Sub-runs carry their parent's owner, so they never conflict with the parent.
 */
import type { EditRecorder } from './editJournal';
/** Name shown in the conflict error (the session title); the owner id is used when unset. */
export declare function setLeaseOwnerTitle(owner: string, title: string): void;
/** A child owner is `${parent}/sub-${n}`. The child may write a path the parent already holds. */
export declare function leaseParentOwner(owner: string): string | undefined;
/** Takes the path for `owner`. Throws when another owner holds it; the owner keeps it otherwise. */
export declare function claimPath(absPath: string, owner: string): void;
/** Drops every path `owner` holds. Call when the run ends. Returns how many were released. */
export declare function releasePathLeases(owner: string): number;
export declare function pathLeaseOwner(absPath: string): string | undefined;
/**
 * A recorder that claims each written path for `owner` before the journal captures it. A refused
 * claim throws before anything is captured or written, so the tool call fails cleanly.
 */
export declare function leasedRecorder(base: EditRecorder, owner: string): EditRecorder;
/** Drops all leases and titles (tests only). */
export declare function resetPathLeasesForTests(): void;
