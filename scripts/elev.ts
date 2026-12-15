import { readFileSync } from 'node:fs';
import { Graph, edgeId } from '../src/core/graph.ts';
import { findRoutes } from '../src/core/router.ts';
import { presetById, NO_CONTEXT } from '../src/core/profiles.ts';
const net = JSON.parse(readFileSync('public/data/lyon-villeurbanne/network.json', 'utf8'));
const g = new Graph(net);
const out = findRoutes(g, { from: [4.832, 45.7578], to: [4.8317, 45.7745] }, { profile: presetById('quotidien'), context: NO_CONTEXT, conditions: { when: new Date(), night: false, weather: null }, works: [], reports: [] });
if (!out.ok) throw 0;
const E = net.edges;
let acc = 0;
for (const s of out.routes[0].edges) { const e = edgeId(s); const fwd = s >= 0; acc += (fwd ? E.climbAB[e] - E.climbBA[e] : E.climbBA[e] - E.climbAB[e]) / 10; console.log(net.names[E.name[e]].padEnd(32), (E.length[e]/10).toFixed(0).padStart(5), 'net', acc.toFixed(1), 'src', E.slopeSource[e], 'kind', E.kind[e]); }
