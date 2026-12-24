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

/**
 * Drift check (§14): what the method says exists must exist. Returns warnings, empty when all holds:
 * every active instruction points to files that exist, a superseded one names its replacement,
 * the work queue is readable, and no iteration was left "in progress" by an older session.
 */
export function driftWarnings(root) {
  const out = [];
  const path = (p) => `${root}/${p}`;
  if (!existsSync(path('docs/quality/consignes.json'))) return ['consignes.json missing'];
  const { consignes } = JSON.parse(readFileSync(path('docs/quality/consignes.json'), 'utf8'));
  for (const c of consignes) {
    if (c.status === 'active') for (const f of c.implemented_in ?? []) if (!existsSync(path(f))) out.push(`${c.id}: ${f} missing`);
    if (c.status === 'remplacée' && !consignes.some((x) => x.id === c.superseded_by && x.status === 'active')) out.push(`${c.id}: superseded without an active replacement`);
  }
  if (!existsSync(path('docs/quality/work-queue.json'))) out.push('work-queue.json missing');
  return out;
}

/** The first work-queue item that does not wait for Adam, or null. */
export function nextWork(root) {
  const p = `${root}/docs/quality/work-queue.json`;
  if (!existsSync(p)) return null;
  const { items } = JSON.parse(readFileSync(p, 'utf8'));
  return items.find((i) => !i.blocked_by) ?? null;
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
    (() => {
      const w = nextWork(root);
      return `- work queue: ${w ? `${w.id} ${w.title}` : 'empty or waiting for Adam'} (« Continue » starts here, method docs/quality/methode-partie-xxiii.md)`;
    })(),
    (() => {
      const d = driftWarnings(root);
      return d.length ? `- DRIFT: ${d.slice(0, 3).join('; ')}${d.length > 3 ? ` (+${d.length - 3})` : ''}` : '- drift check: ok';
    })(),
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
