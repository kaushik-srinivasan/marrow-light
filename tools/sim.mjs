// Randomised playthroughs of the story graph: no crashes, no stuck states, every ending reachable.
// Usage: node tools/sim.mjs [runs]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Story = require('../js/story.js');
const STS = ['tob', 'ada', 'hal', 'nell'];
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const RUNS = +process.argv[2] || 60000;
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
}
console.log('runs', RUNS, 'avg fuel used', (txTotal / RUNS).toFixed(1));
for (const [t, v] of titles) console.log('\n' + t + '  (' + (100 * v.n / RUNS).toFixed(1) + '% of random play, shortest uses ' + v.tick + ' fuel)\n   ' + v.log.filter(l => l[0] !== ' ').join('\n   '));
console.log('\noutcome combos', outcomes.size);
const all = Story.allLines(); const never = all.filter(l => l.id[0] !== 'e' && !nodesHeard.has(l.id)).map(l => l.id);
console.log('voiced lines', all.length, 'chars', all.reduce((a, l) => a + l.text.length, 0), 'never heard:', never.join(',') || 'none');
if (titles.size !== 6 || never.length) { console.error('FAIL'); process.exit(1); }
console.log('OK');
