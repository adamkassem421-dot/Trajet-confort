#!/usr/bin/env node
/**
 * Compact state of the improvement system, for the SessionStart hook and for /ttc-improve-cycle.
 * Prints at most ~20 lines so a resumed session knows where things stand without rereading history.
 */
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

try {
  const root = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
  const read = (p) => JSON.parse(readFileSync(`${root}/${p}`, 'utf8'));
  const { issues } = read('docs/quality/issue-register.json');
  const { iterations } = read('docs/quality/iteration-register.json');
  const open = issues.filter((i) => !['Verified resolved', 'Rejected with justification', 'Deferred'].includes(i.status));
  const by = (s) => open.filter((i) => i.severity === s).length;
  const last = iterations.at(-1);
  const lines = [
    'TTC quality state (docs/quality/):',
    `- last iteration: ${last ? `${last.id} ${last.status} — ${last.objective}` : 'none'}`,
    `- open: ${open.length} (Critical ${by('Critical')}, High ${by('High')}, Medium ${by('Medium')}, Low ${by('Low')})`,
    `- ready for retest: ${open.filter((i) => i.status === 'Ready for retest').map((i) => i.id).join(', ') || 'none'}`,
    `- reopened: ${open.filter((i) => i.status === 'Reopened').map((i) => i.id).join(', ') || 'none'}`,
    `- next action: ${last?.next_action ?? 'run /ttc-improve-cycle'}`,
    'Rules: no deploy or merge to main without Adam\'s approval; skills in .claude/skills/ttc-*; read CLAUDE.md.',
  ];
  console.log(lines.join('\n'));
} catch (e) {
  console.log(`TTC status unavailable: ${e.message.split('\n')[0]}`);
}
