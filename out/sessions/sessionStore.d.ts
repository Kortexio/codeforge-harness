/**
 * Persist AI chat sessions to ~/.CodeForge/ai/sessions/ (with globalState migration).
 */
import * as vscode from 'vscode';
import { StableFacts } from '../agent/stableFacts';
import { type SessionGoal } from './sessionGoal';
import type { ProtocolEntry } from '../agent/protocolHistory';
export type { ProtocolEntry };
export type SessionState = 'running' | 'completed' | 'failed' | 'paused' | 'cancelled';
/** Ask / Plan / Explore / Agent chip stored on one conversation. */
export type SessionChatMode = 'ask' | 'plan' | 'explore' | 'agent';
export declare function parseSessionChatMode(value: unknown): SessionChatMode | undefined;
/** Stored mode when present; otherwise the new-chat default from settings. */
export declare function sessionChatMode(stored: unknown, fallback: SessionChatMode): SessionChatMode;
export interface MessageTimings {
    promptTokens?: number;
    completionTokens?: number;
    durationMs?: number;
    tokensPerSecond?: number;
}
export interface SessionMessage {
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
    /** Model reasoning / chain-of-thought (assistant only). */
    reasoning?: string;
    /** Aggregated LLM timings for this reply (assistant only). */
    timings?: MessageTimings;
    /** Structured checkpoint hidden in the chat, still sent to the model. */
    checkpoint?: string;
    /** Attachment chips shown under the user bubble. */
    attachments?: Array<{
        label: string;
        path?: string;
        kind: string;
    }>;
    /** What the model saw for this user turn (attachment paths, pasted text) when it differs from content. */
    llmContent?: string;
}
export interface ToolTraceEntry {
    id: string;
    name: string;
    arguments: Record<string, unknown>;
    output: string;
    success: boolean;
    error?: string;
    durationMs: number;
    timestamp: string;
    /** Index of the user message this tool call belongs to (0-based among user turns). */
    turn?: number;
}
export interface SessionCheckpoint {
    id: string;
    reason: string;
    createdAt: string;
    messageCount: number;
    toolTraceCount: number;
    rollingSummary?: string;
    pendingToolCall?: {
        name: string;
        arguments: Record<string, unknown>;
    };
}
export interface ChatSession {
    id: string;
    title: string;
    task: string;
    state: SessionState;
    messages: SessionMessage[];
    toolTraces: ToolTraceEntry[];
    /** Assistant tool_calls and tool results, in the order the model saw them. */
    toolProtocol?: ProtocolEntry[];
    checkpoints: SessionCheckpoint[];
    rollingSummary?: string;
    stableFacts?: StableFacts;
    workspaceFolder?: string;
    createdAt: string;
    updatedAt: string;
    model?: string;
    serverName?: string;
    /** Chip for this conversation. Absent on sessions saved before per-session mode. */
    mode?: SessionChatMode;
    /** Objective and next move from the latest structured summary. */
    tldr?: string;
    /** Goal kept until update_goal marks it done. */
    goal?: SessionGoal;
}
export declare class SessionStore {
    private readonly context;
    private readonly _onDidChange;
    readonly onDidChange: vscode.Event<void>;
    private cache;
    private ready;
    private writeQueue;
    private seenDataVersion;
    private writing;
    constructor(context: vscode.ExtensionContext);
    private bootstrap;
    private ensureReady;
    /** Resolves after the SQLite import so views can render the loaded sessions. */
    whenReady(): Promise<void>;
    list(opts?: {
        workspaceOnly?: boolean;
    }): ChatSession[];
    get(id: string): ChatSession | undefined;
    getActiveId(): string | undefined;
    setActiveId(id: string | null): Promise<void>;
    latest(): ChatSession | undefined;
    create(partial: {
        task: string;
        model?: string;
        serverName?: string;
        mode?: SessionChatMode;
    }): Promise<ChatSession>;
    /** Opens `id` when it already exists; otherwise creates that id so a worker can resume the IDE session. */
    ensureSession(id: string, partial: {
        task: string;
        model?: string;
        serverName?: string;
        mode?: SessionChatMode;
    }): Promise<ChatSession>;
    appendMessage(id: string, role: 'user' | 'assistant', content: string, extra?: {
        reasoning?: string;
        timings?: MessageTimings;
        checkpoint?: string;
        attachments?: SessionMessage['attachments'];
        llmContent?: string;
    }): Promise<ChatSession | undefined>;
    replaceLastAssistantMessage(id: string, content: string): Promise<ChatSession | undefined>;
    updateMode(id: string, mode: SessionChatMode): Promise<ChatSession | undefined>;
    updateSessionTitle(id: string, title: string): Promise<ChatSession | undefined>;
    setGoal(id: string, text: string): Promise<ChatSession | undefined>;
    completeGoal(id: string): Promise<ChatSession | undefined>;
    blockGoal(id: string): Promise<ChatSession | undefined>;
    private setGoalStatus;
    /**
     * Clone a session up to (and including) `messageIndex` into a new session.
     * Does not mutate the source. Used by Branch → new tab.
     */
    forkFrom(sourceId: string, messageIndex: number): Promise<ChatSession | undefined>;
    appendToolTrace(id: string, entry: Omit<ToolTraceEntry, 'id' | 'timestamp'> & {
        id?: string;
    }): Promise<void>;
    appendProtocol(id: string, entry: ProtocolEntry): Promise<void>;
    createCheckpoint(id: string, reason: string, pendingToolCall?: SessionCheckpoint['pendingToolCall'], opts?: {
        pause?: boolean;
    }): Promise<SessionCheckpoint | undefined>;
    setRollingSummary(id: string, summary: string): Promise<void>;
    setStableFacts(id: string, facts: StableFacts): Promise<void>;
    updateState(id: string, state: SessionState): Promise<void>;
    /**
     * Drop messages from `messageIndex` onward and tool traces for turns at/after
     * the user-turn count at that index. Used by Restore checkpoint.
     */
    truncateFrom(id: string, messageIndex: number): Promise<ChatSession | undefined>;
    remove(id: string): Promise<void>;
    clear(): Promise<void>;
    /** Chat is disposable. The stop point stays in the workspace memory file. */
    private keepProjectProgress;
    exportSession(id: string): Promise<string | undefined>;
    importSession(filePath: string): Promise<ChatSession | undefined>;
    private migrateFromGlobalState;
    private loadFromDisk;
    /** Another window wrote the database. Skip while this process is mid-write. */
    private reloadIfDbChanged;
    private enqueueWrite;
    private atomicWrite;
    private writeSessionToDisk;
    private writeIndexToDisk;
    /** Write one session (and optionally refresh index.json). */
    private persistChanged;
    /** Migration / full rewrite — every session file + index. */
    private persistAllSessions;
}
