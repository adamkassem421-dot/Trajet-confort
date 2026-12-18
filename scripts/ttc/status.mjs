#!/usr/bin/env node
/**
 * Compact state of the improvement system, for the SessionStart hook and for /ttc-improve-cycle.
 * Prints at most ~20 lines so a resumed session knows where things stand without rereading history.
 * Also prints the open product review (docs/quality/product-review-notes.md, §107) so an
 * interrupted end-of-sprint interview resumes at the unanswered question.
 */
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';

/** Reads the « Revue en cours » section: its review id, state and open question, or null. */
export function reviewState(markdown) {
  const section = markdown.split(/^## /m).find((s) => s.startsWith('Revue en cours'));
  if (!section) return null;
  const field = (label) => section.match(new RegExp(`^- ${label} :\\s*(.+)$`, 'm'))?.[1].trim() ?? null;
  const review = field('Revue');
  if (!review || /^aucune\b/i.test(review)) return null;
  return { review, state: field('État'), question: field('Question ouverte') };
}

export function statusLines(root) {
  const read = (p) => JSON.parse(readFileSync(`${root}/${p}`, 'utf8'));
  const { issues } = read('docs/quality/issue-register.json');
  const { iterations } = read('docs/quality/iteration-register.json');
  const open = issues.filter((i) => !['Verified resolved', 'Rejected with justification', 'Deferred'].includes(i.status));
  const by = (s) => open.filter((i) => i.severity === s).length;
  const last = iterations.at(-1);
  const notes = `${root}/docs/quality/product-review-notes.md`;
  const review = existsSync(notes) ? reviewState(readFileSync(notes, 'utf8')) : null;
  return [
    'TTC quality state (docs/quality/):',
    `- last iteration: ${last ? `${last.id} ${last.status} — ${last.objective}` : 'none'}`,
    `- open: ${open.length} (Critical ${by('Critical')}, High ${by('High')}, Medium ${by('Medium')}, Low ${by('Low')})`,
    `- ready for retest: ${open.filter((i) => i.status === 'Ready for retest').map((i) => i.id).join(', ') || 'none'}`,
    `- reopened: ${open.filter((i) => i.status === 'Reopened').map((i) => i.id).join(', ') || 'none'}`,
    `- next action: ${last?.next_action ?? 'run /ttc-improve-cycle'}`,
    review
      ? `- Adam review: ${review.review} — ${review.state ?? 'état inconnu'}; open question: ${review.question ?? 'none'} (resume there, see docs/quality/methode-revue-adam.md B)`
      : '- Adam review: none open',
    'Rules: no deploy or merge to main without Adam\'s approval; skills in .claude/skills/ttc-*; read CLAUDE.md; brief index docs/quality/brief-coverage.md.',
  ];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const root = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
    console.log(statusLines(root).join('\n'));
  } catch (e) {
    console.log(`TTC status unavailable: ${e.message.split('\n')[0]}`);
  }
}
