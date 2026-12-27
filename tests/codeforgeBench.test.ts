import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '..');
const RUNNER = path.join(ROOT, 'scripts', 'codeforge-bench.mjs');
const CODEFORGE = process.env.CODEFORGE_REPO?.trim() || path.resolve(ROOT, '..', 'CodeForge');
const BENCH = path.join(CODEFORGE, 'benchmarks', 'bench.mjs');

describe('CodeForge bench runner', () => {
	const hasBench = fs.existsSync(BENCH);

	(hasBench ? it : it.skip)('lists the CodeForge tasks through the harness runner', () => {
		const r = spawnSync(process.execPath, [RUNNER, 'list'], {
			cwd: ROOT,
			encoding: 'utf8',
			timeout: 30_000,
		});
		expect(r.status).toBe(0);
		expect(r.stdout).toContain('T1-bugfix-subtotal');
		expect(r.stdout).toContain('CS6-long-router-cards');
	});

	(hasBench ? it : it.skip)(
		'does not pass T1 when the agent is skipped',
		() => {
			const runs = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-bench-runs-'));
			const results = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-bench-results-'));
			const r = spawnSync(
				process.execPath,
				[RUNNER, 'run', '--lang', 'node', '--task', 'T1', '--skip-agent'],
				{
					cwd: ROOT,
					encoding: 'utf8',
					timeout: 180_000,
					env: {
						...process.env,
						CODEFORGE_BENCH_DIR: runs,
						CODEFORGE_BENCH_RESULTS: results,
					},
				}
			);
			expect(r.status).toBe(0);
			expect(r.stdout).toMatch(/FAIL\s+node\s+T1-bugfix-subtotal/);
			const scored = fs
				.readdirSync(results)
				.filter(f => f.endsWith('.json') && !f.endsWith('.agent.json'))
				.map(f => JSON.parse(fs.readFileSync(path.join(results, f), 'utf8')));
			expect(scored.length).toBe(1);
			expect(scored[0].pass).toBe(false);
			expect(scored[0].score).toBeLessThan(100);
			expect(scored[0].hidden.fail).toBeGreaterThan(0);
		},
		180_000
	);
});
