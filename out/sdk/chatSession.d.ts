/**
 * Headless chat host: session, modes, attachments, slash, streaming, steering.
 * Same agent path as CodeForge chat Agent mode, without the webview.
 */
import { type SessionChatMode, type ChatSession as StoredSession } from '../sessions/sessionStore';
import { type PendingAttachment } from './attachments';
import { type ApprovalDecision, type ApprovalRequest, type AskUserRequest } from './hostHooks';
import type { HarnessLlm, HarnessMode, LoopExit } from './runAgent';
export declare const CONTINUE_TURN_PROMPT = "Continue the unfinished work from the previous turn. Pick up from the last tool results and remaining plan items.";
export interface ChatSessionOptions {
    workspace: string;
    llm?: HarnessLlm;
    codeforgeHome?: string;
    sessionId?: string;
    mode?: HarnessMode;
    weakProfile?: boolean;
    connectMcp?: boolean;
    limits?: {
        maxSteps?: number;
        hardCap?: number;
    };
    onStreamingText?: (text: string) => void;
    onActivity?: (ev: {
        kind?: string;
        label?: string;
        detail?: string;
        toolStatus?: string;
    }) => void;
    onStatus?: (text: string) => void;
    onLoopExit?: (exit: LoopExit) => void;
    onApproval?: (request: ApprovalRequest) => Promise<ApprovalDecision> | ApprovalDecision;
    onAskUser?: (request: AskUserRequest) => Promise<string | undefined> | string | undefined;
    onNotify?: (input: {
        title: string;
        message: string;
        level: string;
    }) => Promise<void> | void;
}
export interface ChatSendOptions {
    attachments?: Array<PendingAttachment | string>;
    images?: Array<{
        mime: string;
        dataUrl: string;
        label?: string;
    }>;
}
export interface ChatTurnResult {
    reply: string;
    loopExit: LoopExit;
    sessionId: string;
    continueAvailable: boolean;
    slash?: boolean;
}
export declare class ChatSession {
    readonly workspace: string;
    readonly home: string;
    private llm;
    private mode;
    private weak;
    private connectMcp;
    private store;
    private sessionId;
    private queue;
    private abort;
    private running;
    private lastExit;
    private loopTimer;
    private runKind;
    private opts;
    private runtime;
    constructor(opts: ChatSessionOptions);
    private inSession;
    get id(): string;
    get currentMode(): SessionChatMode;
    get continueAvailable(): boolean;
    open(): Promise<StoredSession>;
    private openInSession;
    listSessions(): StoredSession[];
    rename(title: string): Promise<StoredSession | undefined>;
    setMode(mode: SessionChatMode): Promise<void>;
    steer(note: string): void;
    cancel(): void;
    close(): void;
    continueTurn(): Promise<ChatTurnResult>;
    send(text: string, sendOpts?: ChatSendOptions): Promise<ChatTurnResult>;
    private sendInSession;
    private historyForLlm;
    private resolveAttachments;
    private runTurn;
    private slashResult;
    private dispatchSlash;
}
export declare function openChatSession(opts: ChatSessionOptions): Promise<ChatSession>;
export declare function newSessionId(): string;
