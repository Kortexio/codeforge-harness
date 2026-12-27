/**
 * Host callbacks for a UI-less SDK. ChatSession installs them for the turn.
 */

import { getSessionContext } from '../storage/sessionContext';

export interface ApprovalRequest {
	tool: string;
	arguments: Record<string, unknown>;
	risk: 'low' | 'medium' | 'high' | 'critical';
	reason: string;
	sessionTitle?: string;
	workspaceRoot?: string;
}

export interface ApprovalDecision {
	approved: boolean;
	scope?: 'once' | 'session' | 'always' | 'edits-session' | 'edits-always' | 'browser-session' | 'browser-always';
}

export interface AskUserRequest {
	question: string;
	options?: string[];
	multiple?: boolean;
	allowFreeText?: boolean;
}

export interface HostHooks {
	onApproval?: (request: ApprovalRequest) => Promise<ApprovalDecision> | ApprovalDecision;
	onAskUser?: (request: AskUserRequest) => Promise<string | undefined> | string | undefined;
	onNotify?: (input: { title: string; message: string; level: string }) => Promise<void> | void;
}

let hooks: HostHooks = {};

export function setHostHooks(next: HostHooks): void {
	const session = getSessionContext();
	if (session) session.hooks = next;
	else hooks = next;
}

export function getHostHooks(): HostHooks {
	const fromSession = getSessionContext()?.hooks;
	return (fromSession as HostHooks | undefined) ?? hooks;
}

export function clearHostHooks(): void {
	const session = getSessionContext();
	if (session) session.hooks = {};
	else hooks = {};
}
