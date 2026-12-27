/**
 * Per-session runtime for in-process multi-user / multi-session hosts.
 * homeRoot(), the vscode mock, hooks, and keyed stores read this context.
 * CODEFORGE_HOME remains the CLI fallback when no session is active.
 */

import { AsyncLocalStorage } from 'async_hooks';

export interface SessionContext {
	home: string;
	workspace?: string;
	sessionId?: string;
	profileHome?: string;
	hostPolicy?: string;
	hooks?: unknown;
	unattended?: boolean;
	config?: Record<string, unknown>;
	diagnostics?: Map<string, unknown>;
	memoryProvider?: unknown;
	agentRoot?: string;
}

const ALS_KEY = Symbol.for('codeforge.sessionAls');
const als = new AsyncLocalStorage<SessionContext>();
(globalThis as Record<symbol, unknown>)[ALS_KEY] = als;

export function getSessionContext(): SessionContext | undefined {
	return als.getStore();
}

export function runWithSession<T>(ctx: SessionContext, fn: () => T): T {
	return als.run(ctx, fn);
}

/** Empty when no session is active, so CLI / unit tests keep the process fallback. */
export function sessionScopeKey(): string {
	const ctx = getSessionContext();
	if (!ctx?.home?.trim()) return '';
	// Key by home + workspace. sessionId is assigned during open() and must not
	// change the slot after stores were initialized.
	return `${ctx.home}|${ctx.workspace || ''}`;
}

export function sessionHomeConfigured(): boolean {
	return Boolean(getSessionContext()?.home?.trim() || process.env.CODEFORGE_HOME?.trim());
}

export function hostPolicy(): string {
	return getSessionContext()?.hostPolicy?.trim() || process.env.CODEFORGE_HOST_POLICY?.trim() || '';
}

export function sessionBound<T>(
	slots: Map<string, T>,
	fallback: { value: T | undefined },
	create: () => T,
	replace = false
): T {
	const key = sessionScopeKey();
	if (!key) {
		if (replace || fallback.value === undefined) fallback.value = create();
		return fallback.value;
	}
	if (replace || !slots.has(key)) slots.set(key, create());
	const value = slots.get(key) as T;
	fallback.value = value;
	return value;
}

export function sessionBoundGet<T>(slots: Map<string, T>, fallback: T | undefined): T | undefined {
	const key = sessionScopeKey();
	if (!key) return fallback;
	return slots.has(key) ? slots.get(key) : undefined;
}
