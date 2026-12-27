/**
 * Disk-backed execution traces under ~/.CodeForge/ai/traces/
 */
import * as vscode from 'vscode';
export type TraceLevel = 'none' | 'basic' | 'detailed';
export interface TraceEvent {
    id: string;
    type: 'llm' | 'tool' | 'approval' | 'compact' | 'error' | 'info' | 'state';
    label: string;
    detail?: string;
    durationMs?: number;
    tokensIn?: number;
    tokensOut?: number;
    costEstimate?: number;
    timestamp: string;
    sessionId?: string;
}
export declare class TraceService {
    private readonly output;
    private events;
    private sequence;
    private sessionId?;
    private runFile?;
    constructor(output: vscode.OutputChannel);
    setSession(sessionId?: string): void;
    getLevel(): TraceLevel;
    clear(): void;
    getEvents(): TraceEvent[];
    record(partial: Omit<TraceEvent, 'id' | 'timestamp'>): void;
    private appendDisk;
    llm(opts: {
        label: string;
        durationMs: number;
        tokensIn?: number;
        tokensOut?: number;
        detail?: string;
        /** Only from a price the server declares; local servers have none. */
        costEstimate?: number;
    }): void;
    tool(opts: {
        name: string;
        durationMs: number;
        success: boolean;
        detail?: string;
    }): void;
    state(label: string, detail?: string): void;
    info(label: string, detail?: string): void;
    error(label: string, detail?: string): void;
    showSummary(): void;
    private format;
}
export declare function initTrace(output: vscode.OutputChannel): TraceService;
export declare function getTrace(): TraceService | undefined;
