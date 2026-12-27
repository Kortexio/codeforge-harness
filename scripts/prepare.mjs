/**
 * Compile TypeScript when a consumer installs from GitHub.
 * A published tarball already contains out/, so this script is a no-op there.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'out', 'index.js');
if (fs.existsSync(entry)) process.exit(0);

function run(command, args) {
	const result = spawnSync(command, args, {
		cwd: root,
		stdio: 'inherit',
		shell: process.platform === 'win32',
	});
	return result.status === 0;
}

const localTsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
if (fs.existsSync(localTsc) && run(process.execPath, [localTsc, '-p', 'tsconfig.json'])) {
	process.exit(0);
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
if (run(npx, ['--yes', '-p', 'typescript@5.9.3', 'tsc', '-p', 'tsconfig.json'])) {
	process.exit(0);
}

console.error('NotRun: could not compile the harness. Install failed because out/index.js is missing.');
process.exit(1);
