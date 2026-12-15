import { readFileSync } from 'node:fs';
import { Graph } from '../src/core/graph.ts';
import { findRoutes } from '../src/core/router.ts';
import { summarize, compareRoutes, explainDifference, fmtDist, fmtDuration } from '../src/core/summary.ts';
import { presetById, NO_CONTEXT } from '../src/core/profiles.ts';
import type { NetworkFile } from '../src/core/network.ts';

const net = JSON.parse(readFileSync('public/data/lyon-villeurbanne/network.json', 'utf8')) as NetworkFile;
const t0 = performance.now();
const g = new Graph(net);
console.log('graph', Math.round(performance.now() - t0), 'ms');
const trips: [string, [number, number], [number, number]][] = [
  ['Bellecour → Croix-Rousse', [4.832, 45.7578], [4.8317, 45.7745]],
  ['Saint-Jean → Fourvière', [4.827, 45.7608], [4.8226, 45.7623]],
  ['Part-Dieu → Gratte-Ciel', [4.859, 45.7605], [4.8806, 45.7697]],
  ['Hôtel de Ville → Croix-Rousse', [4.8357, 45.7676], [4.8317, 45.7745]],
];
for (const [name, from, to] of trips) {
  for (const pid of ['quotidien', 'fauteuil', 'effort-limite']) {
    const t = performance.now();
    const out = findRoutes(g, { from, to }, { profile: presetById(pid), context: NO_CONTEXT, conditions: { when: new Date(), night: false, weather: null }, works: [], reports: [] });
    const ms = Math.round(performance.now() - t);
    if (!out.ok) { console.log(name, pid, 'FAIL', out.message); continue; }
    const sums = compareRoutes(out.routes.map((r, i) => summarize(g, r, { profile: presetById(pid), context: NO_CONTEXT, conditions: { when: new Date(), night: false, weather: null }, works: [], reports: [] }, i)));
    console.log(`\n${name} [${pid}] ${ms} ms, ref ${fmtDuration(out.referenceTime)}`);
    for (const s of sums) console.log(`  ${s.title}: ${fmtDist(s.length)} ${fmtDuration(s.duration)} +${Math.round(s.climb)}m max ${s.steepestUp?.grade.toFixed(1)}% (${s.steepestUp?.source}) esc ${s.stairsVerified}/${s.stairsSuspected} score ${s.globalScore} cov ${s.globalCoverage.toFixed(2)} warn ${s.warnings.length} steps ${s.steps.length}`,
      s === sums[0] ? '' : '| ' + explainDifference(s, sums[0]!).join('; '));
  }
}
import { findTransit } from '../src/core/transit.ts';
for (const [name, from, to] of trips) {
  const t = performance.now();
  const tr = findTransit(g, from, to, { profile: presetById('fauteuil'), context: NO_CONTEXT, conditions: { when: new Date(), night: false, weather: null }, works: [], reports: [] });
  console.log('TRANSIT', name, Math.round(performance.now() - t), 'ms', tr ? `${tr.legs.map((l) => `${l.mode} ${l.line} ${l.board.name} → ${l.alight.name}`).join(' + ')}, total ${fmtDuration(tr.total)} walk ${fmtDuration(tr.walkTime)} edges ${tr.walkToStop.length}/${tr.walkFromStop.length}` : 'none');
}
