// Randomised playthroughs of the story graph: no crashes, no stuck states, every ending reachable.
// Usage: node tools/sim.mjs [runs]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Story = require('../js/story.js');
const STS = ['tob', 'ada', 'hal', 'nell'];
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const RUNS = +process.argv[2] || 60000;
const logs = new Map(); const epiUsed = new Set(); const caseSets = new Set();
const titles = new Map(); const outcomes = new Map(); const nodesHeard = new Set(); let txTotal = 0;
function listen(S, deaf, log, late) {
  let moved = true, guard = 0;
  while (moved && guard++ < 50) { moved = false;
    for (const st of STS) { if (st === 'nell' && deaf) continue; if (st === late && S.tick < 4) continue;
      const p = Story.pending(S, st);
      if (p.fresh) { Story.deliver(S, st); nodesHeard.add(S.at[st]); log.push('  <' + S.at[st]); Story.markHeard(S, st); moved = true; } } }
}
for (let r = 0; r < RUNS; r++) {
  const S = Story.create(); const log = []; const deaf = rnd() < 0.4; const late = rnd() < 0.2 ? ['ada', 'hal'][Math.floor(rnd() * 2)] : null; const pWait = rnd() * 0.4, pLamp = rnd() * 0.6, pEnd = rnd() < 0.3 ? 0.08 : 0;
  let steps = 0;
  while (!S.over) {
    if (++steps > 200) throw new Error('stuck: ' + log.join('\n'));
    listen(S, deaf, log, late);
    if (rnd() < pLamp) { S.lamp = S.lamp === 'north' ? 'south' : 'north'; log.push('lamp>' + S.lamp); }
    if (Story.canStandDown(S) && rnd() < 0.5) break;
    if (rnd() < pEnd) break;
    const acts = [];
    for (const st of STS) { if (st === 'nell' && deaf) continue; Story.choices(S, st).forEach((c, i) => acts.push([st, i, c.t])); }
    if (!acts.length || rnd() < pWait) { Story.wait(S); log.push('wait'); continue; }
    const a = acts[Math.floor(rnd() * acts.length)];
    if (!Story.choose(S, a[0], a[1])) throw new Error('choose failed');
    log.push(a[0] + ': ' + a[2]);
  }
  listen(S, deaf, log, late);
  if (S.tick > Story.MAX_TX) throw new Error('tick overflow');
  const f = Story.finalize(S); txTotal += S.tick;
  for (const l of f.lines) if (!Story.E[l]) throw new Error('missing epilogue line ' + l);
  const o = f.ada + '/' + f.hal + '/' + f.nell; outcomes.set(o, (outcomes.get(o) || 0) + 1);
  const t = titles.get(f.title);
  if (!t) titles.set(f.title, { n: 1, log, tick: S.tick }); else { t.n++; if (log.length < t.log.length) { t.log = log; t.tick = S.tick; } }

  // ---- Act 2 from wherever Act 1 ended ----
  const A = Story.startAct2(S); const log2 = []; const ST2 = ['tob', 'life', 'ada', 'hal', 'nell']; const deaf2 = rnd() < 0.25 ? ['ada', 'hal', 'nell'][Math.floor(rnd() * 3)] : null;
  const p2Wait = rnd() * 0.5, p2Lamp = rnd() * 0.5; let steps2 = 0;
  const listen2 = () => { let moved = true, guard = 0; while (moved && guard++ < 60) { moved = false; for (const st of ST2) { if (st === deaf2) continue; const p = Story.pending(S, st);
    if (p.fresh) { if (typeof p.text !== 'string' || !p.text) throw new Error('bad text at ' + p.id); Story.deliver(S, st); nodesHeard.add(S.at[st]); log2.push('  <' + S.at[st]); Story.markHeard(S, st); moved = true; } } } };
  while (!Story.canStandDown(S)) {
    if (++steps2 > 300) throw new Error('act 2 stuck after: ' + f.title + '\n' + log2.join('\n') + '\n' + JSON.stringify(S.a2, (k, v) => k === 'F' ? undefined : v));
    listen2();
    if (Story.canStandDown(S)) break;
    if (rnd() < p2Lamp) { S.lamp = S.lamp === 'north' ? 'south' : 'north'; log2.push('lamp>' + S.lamp); }
    const acts = [];
    for (const st of ST2) { if (st === deaf2) continue; Story.choices(S, st).forEach((c, i) => acts.push([st, i, c.t, c.free])); }
    if (!acts.length || rnd() < p2Wait) { if (!Story.wait(S) && !acts.length) throw new Error('act 2 dead end: nothing to do, crank spent\n' + log2.join('\n')); log2.push('wait'); continue; }
    const a = acts[Math.floor(rnd() * acts.length)];
    if (!Story.choose(S, a[0], a[1])) throw new Error('act 2 choose failed ' + a[2]);
    log2.push(a[0] + ': ' + a[2]);
  }
  if (S.tick > Story.MAX2) throw new Error('crank overflow');
  const f2 = Story.finalize2(S);
  for (const l of f2.lines) { if (!Story.E[l]) throw new Error('missing act 2 epilogue line ' + l); epiUsed.add(l); }
  if (f2.key !== f.key) throw new Error('act 2 changed the storm ending');
  const lg = logs.get(f2.logTitle);
  if (!lg) logs.set(f2.logTitle, { n: 1, log: log2, from: f.title }); else { lg.n++; if (log2.length < lg.log.length) { lg.log = log2; lg.from = f.title; } }
  caseSets.add(Object.keys(A.cases).sort().join('+'));
}
console.log('runs', RUNS, 'avg fuel used', (txTotal / RUNS).toFixed(1));
for (const [t, v] of titles) console.log('\n' + t + '  (' + (100 * v.n / RUNS).toFixed(1) + '% of random play, shortest uses ' + v.tick + ' fuel)\n   ' + v.log.filter(l => l[0] !== ' ').join('\n   '));
for (const [t, v] of logs) console.log('\nACT 2 -> ' + t + '  (' + (100 * v.n / RUNS).toFixed(1) + '% of random play; shortest after ' + v.from + ')\n   ' + v.log.filter(l => l[0] !== ' ').join('\n   '));
console.log('\nact 2 case sets seen:', [...caseSets].join(' | '));
console.log('\noutcome combos', outcomes.size);
const all = Story.allLines(); const never = all.filter(l => l.id[0] !== 'e' && !nodesHeard.has(l.id)).map(l => l.id).concat(Object.keys(Story.E).filter(k => k.startsWith('e2_') && !epiUsed.has(k)));
console.log('lines', all.length, '(act 1:', all.filter(l => l.act === 1).length + ', act 2:', all.filter(l => l.act === 2).length + ')', 'chars', all.reduce((a, l) => a + l.text.length, 0), 'never reached:', never.join(',') || 'none');
if (titles.size !== 6 || logs.size !== 5 || never.length) { console.error('FAIL: storm endings ' + titles.size + '/6, log endings ' + logs.size + '/5'); process.exit(1); }
console.log('OK');
