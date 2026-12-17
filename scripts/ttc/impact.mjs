#!/usr/bin/env node
/**
 * Impact analysis (ttc-impact-review): which feature areas, personas and tests a change touches.
 *
 *   node scripts/ttc/impact.mjs                 # changes since origin/main (committed + working tree)
 *   node scripts/ttc/impact.mjs <base-ref>      # changes since another ref
 *   node scripts/ttc/impact.mjs --files a.ts b.css
 *
 * Deterministic: no AI involved. The orchestrator reads the result and decides the test level.
 */
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const read = (p) => JSON.parse(readFileSync(`${root}/${p}`, 'utf8'));
const map = read('docs/quality/impact-map.json');
const panel = read('docs/research/personas/panel.json').personas;
const issues = read('docs/quality/issue-register.json').issues;

const args = process.argv.slice(2);
let files;
if (args[0] === '--files') files = args.slice(1);
else {
  const base = args[0] ?? 'origin/main';
  const sh = (c) => execSync(c, { cwd: root }).toString().split('\n').filter(Boolean);
  files = [...new Set([...sh(`git diff --name-only ${base}...HEAD`), ...sh('git diff --name-only HEAD'), ...sh('git ls-files --others --exclude-standard')])];
}

/** glob with | alternatives, ** and * */
const toRe = (g) =>
  new RegExp('^(' + g.split('|').map((p) => p.replace(/[.+^${}()[\]\\]/g, '\\$&').replace(/\*\*/g, '§').replace(/\*/g, '[^/]*').replace(/§/g, '.*')).join('|') + ')$');

const areas = new Set();
const tests = new Set(map.always);
let level = 0;
const unmatched = [];
const rulesHit = new Set();
for (const f of files) {
  const rule = map.rules.find((r) => toRe(r.glob).test(f));
  if (!rule) { unmatched.push(f); continue; }
  rulesHit.add(rule.glob);
  rule.areas.forEach((a) => areas.add(a));
  rule.tests.forEach((t) => tests.add(`npx vitest run ${t}`));
  level = Math.max(level, rule.level_hint);
}
// a source file nobody mapped is uncertainty: widen to level 2 rather than assume no impact
if (unmatched.some((f) => f.startsWith('src/'))) level = Math.max(level, 2);
// many separate parts of the product changed at once: complete verification
if (rulesHit.size >= 4 && areas.size >= 5) level = 3;

const personas = panel
  .map((p) => ({ id: p.id, hits: p.feature_areas.filter((a) => areas.has(a)).length }))
  .filter((p) => p.hits > 0)
  .sort((a, b) => b.hits - a.hits);
const grep = [...new Set([...areas].flatMap((a) => (map.e2e_by_area[a] ?? '').split('|')).filter(Boolean))].join('|');
if (grep) tests.add(`CHROME_PATH=/usr/bin/google-chrome npx playwright test -g "${grep}"`);

const retest = issues.filter(
  (i) => ['Ready for retest', 'Verified resolved'].includes(i.status) && (i.feature_areas ?? []).some((a) => areas.has(a)),
);

const out = {
  files: files.length,
  unmatched,
  areas: [...areas],
  level,
  level_meaning: ['docs only: no persona run', 'Level 1 targeted', 'Level 2 cross-functional', 'Level 3 complete'][level],
  personas_first: personas.slice(0, level >= 3 ? 12 : level === 2 ? 4 : 2).map((p) => p.id),
  personas_also_affected: personas.slice(level >= 3 ? 12 : level === 2 ? 4 : 2).map((p) => p.id),
  run_first: [...tests],
  issues_to_recheck: retest.map((i) => `${i.id} ${i.status}`),
};
console.log(JSON.stringify(out, null, 1));
