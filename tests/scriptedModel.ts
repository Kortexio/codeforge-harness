export type ScriptedToolCall = {
	id?: string;
	name: string;
	arguments: Record<string, unknown> | string;
};

export type ScriptedStepResult = {
	content?: string;
	tool_calls?: ScriptedToolCall[];
	finish_reason?: string;
};

export type ScriptedRequestBody = {
	model?: string;
	messages?: unknown[];
	tools?: unknown[];
	stream?: boolean;
	[key: string]: unknown;
};

export type ScriptedStep = (requestBody: ScriptedRequestBody) => ScriptedStepResult;

let steps: ScriptedStep[] = [];
let originalFetch: typeof fetch | undefined;
let stepIndex = 0;
let dispatch: ScriptedStep | undefined;

function jsonResponse(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'Content-Type': 'application/json' },
	});
}

async function scriptedFetch(input: string | URL | { url: string }, init?: RequestInit): Promise<Response> {
	const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
	if (!/\/chat\/completions\/?$/i.test(url.replace(/\?.*$/, ''))) {
		if (!originalFetch) {
			return jsonResponse({ error: 'not found' }, 404);
		}
		return originalFetch(input as Parameters<typeof fetch>[0], init);
	}
	let body: ScriptedRequestBody = {};
	try {
		body = JSON.parse(String(init?.body ?? '{}')) as ScriptedRequestBody;
	} catch {
		body = {};
	}
	const step = dispatch
		? dispatch(body)
		: stepIndex >= steps.length
			? { content: 'blocked: scripted model exhausted — stopping.', finish_reason: 'stop' }
			: steps[stepIndex++]!(body);
	const tool_calls = (step.tool_calls ?? []).map((tc, i) => ({
		id: tc.id ?? `call_${stepIndex}_${i}`,
		type: 'function' as const,
		function: {
			name: tc.name,
			arguments: typeof tc.arguments === 'string' ? tc.arguments : JSON.stringify(tc.arguments ?? {}),
		},
	}));
	return jsonResponse({
		id: `scripted-${stepIndex}`,
		object: 'chat.completion',
		choices: [
			{
				index: 0,
				message: {
					role: 'assistant',
					content: step.content ?? '',
					...(tool_calls.length ? { tool_calls } : {}),
				},
				finish_reason: step.finish_reason ?? (tool_calls.length ? 'tool_calls' : 'stop'),
			},
		],
		usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
	});
}

export function installScriptedModel(script: ScriptedStep[]): void {
	steps = [...script];
	dispatch = undefined;
	stepIndex = 0;
	if (!originalFetch) originalFetch = globalThis.fetch;
	globalThis.fetch = scriptedFetch as typeof fetch;
}

export function installDispatchModel(handler: ScriptedStep): void {
	steps = [];
	dispatch = handler;
	stepIndex = 0;
	if (!originalFetch) originalFetch = globalThis.fetch;
	globalThis.fetch = scriptedFetch as typeof fetch;
}

export function uninstallScriptedModel(): void {
	if (originalFetch) {
		globalThis.fetch = originalFetch;
		originalFetch = undefined;
	}
	steps = [];
	dispatch = undefined;
	stepIndex = 0;
}

export function callTool(name: string, args: Record<string, unknown>): ScriptedStep {
	return () => ({ content: '', tool_calls: [{ name, arguments: args }] });
}

export function reply(content: string): ScriptedStep {
	return () => ({ content, finish_reason: 'stop' });
}
