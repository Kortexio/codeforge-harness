import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

function sleepMs(ms: number): void {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function git(workspace: string, args: string[]): { ok: boolean; stdout: string; stderr: string } {
	let last = { ok: false, stdout: '', stderr: '' };
	for (let attempt = 0; attempt < 25; attempt++) {
		const r = spawnSync('git', ['-C', workspace, ...args], { encoding: 'utf8' });
		last = {
			ok: r.status === 0,
			stdout: r.stdout || '',
			stderr: r.stderr || '',
		};
		if (last.ok) return last;
		if (!/index\.lock/i.test(last.stderr)) return last;
		sleepMs(40 * (attempt + 1));
	}
	return last;
}

/** Unified diff of tracked and untracked files after a harness run. */
export function collectGitPatch(
	workspace: string,
	opts: { exclude?: string[] } = {}
): { patch: string; error?: string } {
	if (!fs.existsSync(path.join(workspace, '.git'))) {
		return { patch: '', error: 'workspace is not a git repository' };
	}
	const intent = git(workspace, ['add', '-N', '.']);
	if (!intent.ok) {
		return { patch: '', error: intent.stderr.trim() || 'git add -N failed' };
	}
	const exclude = (opts.exclude || []).flatMap(prefix => {
		const clean = prefix.replace(/\\/g, '/').replace(/\/+$/, '');
		return [`:(exclude)${clean}`, `:(exclude)${clean}/**`];
	});
	const diff = git(workspace, ['diff', '--binary', '--no-color', '--', '.', ...exclude]);
	git(workspace, ['reset', '-q']);
	if (!diff.ok) {
		return { patch: '', error: diff.stderr.trim() || 'git diff failed' };
	}
	return { patch: diff.stdout };
}
