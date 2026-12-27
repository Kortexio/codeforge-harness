export type ExploreCapDecision = 'ok' | 'escalate' | 'refuse';
export type ExploreCap = {
    /** Record one completed tool; returns what the loop should do next. */
    onTool(name: string, effectful: boolean): ExploreCapDecision;
    streak(): number;
    /** True once the streak has reached limit + refuseAfter. The loop refuses the next explore call. */
    shouldRefuse(): boolean;
    reset(): void;
};
export declare function exploreCapEnabled(weakHarness: boolean, profile: {
    loop?: {
        exploreCap?: boolean;
    };
}): boolean;
export declare function createExploreCap(opts: {
    enabled: boolean;
    /** Consecutive explore tools before escalate (default 8). */
    limit?: number;
    /** Extra explore tools after escalate before refuse (default 4). */
    refuseAfter?: number;
}): ExploreCap;
export declare const EXPLORE_CAP_REFUSAL: string;
