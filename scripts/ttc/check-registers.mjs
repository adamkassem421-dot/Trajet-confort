#!/usr/bin/env node
/**
 * Validates the quality registers so a later session can trust them.
 *   node scripts/ttc/check-registers.mjs      (exit 1 with the list of problems)
 * Rules enforced:
 *  - stable unique ids, known statuses and severities;
 *  - "Verified resolved" needs a last verification with evidence (never "code was changed");
 *  - "Rejected with justification" needs a justification;
 *  - every persona named exists in the panel;
 *  - iterations reference known issues; token figures are measured or explicitly null.
 */
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const read = (p) => JSON.parse(readFileSync(`${root}/${p}`, 'utf8'));
const errors = [];
const fail = (m) => errors.push(m);

export const STATUSES = [
  'New', 'Under investigation', 'Confirmed', 'Planned', 'In progress', 'Ready for retest',
  'Verified resolved', 'Reopened', 'Blocked', 'Deferred', 'Rejected with justification',
];
const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];
const KINDS = ['issue', 'hypothesis', 'proposal'];

const personas = new Set(read('docs/research/personas/panel.json').personas.map((p) => p.id));
const { issues } = read('docs/quality/issue-register.json');
const ids = new Set();
for (const i of issues) {
  const at = i.id ?? '(no id)';
  if (!/^[A-Z]{2,5}-\d{3}$/.test(i.id ?? '')) fail(`${at}: id must look like ACC-014`);
  if (ids.has(i.id)) fail(`${at}: duplicate id`);
  ids.add(i.id);
  if (!STATUSES.includes(i.status)) fail(`${at}: unknown status "${i.status}"`);
  if (!SEVERITIES.includes(i.severity)) fail(`${at}: unknown severity "${i.severity}"`);
  if (!KINDS.includes(i.kind)) fail(`${at}: kind must be issue, hypothesis or proposal`);
  for (const k of ['first_detected', 'found_by', 'component', 'problem', 'evidence', 'acceptance_criterion']) if (!i[k]) fail(`${at}: missing ${k}`);
  for (const p of i.affected_personas ?? []) if (!personas.has(p)) fail(`${at}: unknown persona ${p}`);
  if (i.status === 'Verified resolved') {
    const v = i.last_verification;
    if (!v || !v.iteration || !v.by || !v.evidence) fail(`${at}: "Verified resolved" needs last_verification {iteration, by, evidence}`);
    if (v && v.by === i.fixed_by) fail(`${at}: verified by the same agent that fixed it`);
  }
  if (i.status === 'Rejected with justification' && !i.justification) fail(`${at}: rejection needs a justification`);
  if (i.status === 'Reopened' && !(i.regression_history ?? []).length) fail(`${at}: reopened without regression_history`);
}

const { iterations } = read('docs/quality/iteration-register.json');
for (const it of iterations) {
  for (const id of [...(it.issues_retested ?? []), ...(it.issues_new ?? [])]) if (!ids.has(id)) fail(`${it.id}: unknown issue ${id}`);
  for (const p of it.personas ?? []) if (!personas.has(p.id ?? p)) fail(`${it.id}: unknown persona ${p.id ?? p}`);
}

const { runs } = read('docs/quality/token-usage.json');
for (const r of runs) {
  if (!('total_tokens' in r)) fail(`token run ${r.agent}: total_tokens must be a measured number or null`);
  if (r.total_tokens !== null && typeof r.total_tokens !== 'number') fail(`token run ${r.agent}: total_tokens not a number`);
}

if (errors.length) {
  console.error(`Registers: ${errors.length} problem(s)\n- ` + errors.join('\n- '));
  process.exit(1);
}
console.log(`Registers OK: ${issues.length} issues, ${iterations.length} iterations, ${runs.length} measured agent runs.`);
