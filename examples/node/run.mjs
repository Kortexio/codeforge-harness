import { runAgent } from '@kortexio/codeforge-harness';

const workspace = process.argv[2];
const task = process.argv[3] || 'Fix the failing test described in the issue.';
if (!workspace) {
	console.error('usage: node examples/node/run.mjs <workspace> [task]');
	process.exit(2);
}

const result = await runAgent({
	workspace,
	task,
	llm: {
		baseUrl: process.env.CODEFORGE_BASE_URL || 'http://127.0.0.1:11434/v1',
		apiKey: process.env.CODEFORGE_API_KEY || '',
		model: process.env.CODEFORGE_MODEL || 'qwen4-35b-a3b',
	},
	limits: { maxSteps: 30, timeoutMs: 600_000 },
});

console.log(JSON.stringify({ loopExit: result.loopExit, patch: result.patch }, null, 2));
process.exit(result.loopExit === 'done' ? 0 : 1);
