/**
 * Tool names the Node harness announces for a mode / groups / weak profile.
 * Used by parity tests so Python and .NET can match this list.
 */

import * as fs from 'fs';
import * as path from 'path';
import { mutationSurface } from '../agent/applyPatch';
import { agentToolGroups } from '../agent/toolPermissions';
import { toolNamesFor } from '../agent/toolsets';
import { readAiPref } from '../settings/agentPrefs';
import { sessionsInWorkspace, stateDbEnabled } from '../storage/stateDb';
import { packageRoot } from './hostContext';

export function catalogToolNames(): string[] {
	const file = path.join(packageRoot(), 'contract', 'agent-tools.json');
	const rows = JSON.parse(fs.readFileSync(file, 'utf8')) as Array<{ function?: { name?: string } }>;
	return rows.map(row => String(row.function?.name || '')).filter(Boolean);
}

export function announcedToolNames(opts: {
	mode: string;
	workspace?: string;
	weak: boolean;
	toolGroups?: string[];
	mcpAvailable?: boolean;
	chatSession?: boolean;
	model?: string;
}): string[] {
	const allNames = catalogToolNames();
	const mode = opts.mode || 'agent';
	const agentBuild = mode === 'agent';
	const configured =
		opts.toolGroups ??
		(opts.chatSession
			? ['web', 'browser', 'computer', 'system', 'interaction', 'git', 'wiki', 'media']
			: (() => {
					try {
						return readAiPref<string[]>('toolGroups', []) ?? [];
					} catch {
						return [];
					}
				})());
	const groups = agentToolGroups(configured, { agentBuild });
	const names = toolNamesFor('implement', 'implement the task', {
		weakProfile: opts.weak,
		allNames,
		planMode: mode === 'plan',
		askMode: mode === 'ask',
		exploreOnly: mode === 'explore',
		mcpAvailable: opts.mcpAvailable === true,
		toolGroups: groups,
	});
	const surface =
		!opts.chatSession && !opts.weak
			? 'edit-write'
			: mutationSurface(opts.model || '', opts.weak ? 'weak' : 'strong');
	if (surface === 'edit-write') names.delete('apply_patch');
	if (surface === 'patch-only') {
		names.delete('edit');
		names.delete('write');
	}
	if (names.has('search_history')) {
		let include = false;
		try {
			include = stateDbEnabled() && sessionsInWorkspace(opts.workspace) > 1;
		} catch {
			include = false;
		}
		if (!include) names.delete('search_history');
	}
	return [...names].sort();
}
