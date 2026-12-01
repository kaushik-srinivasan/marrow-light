// Exhaustive search of the whole story graph (both halves of the night): every order of listening, lamp moves,
// replies, waiting and standing down. Proves there is no clean run: every way of playing loses a life, a vessel,
// or leaves the child on the marker until daylight. Also checks that each person can still be saved in some run.
// Usage: node tools/prove.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Story = require('../js/story.js');
const clone = S => structuredClone(S);
const CAP = +process.argv[2] || 1500000;      // stop rather than eat the machine: each state costs about 50 bytes of memory
const capped = n => { if (n > CAP) { console.error('STOPPED: more than ' + CAP + ' states; raise the cap as the first argument if memory allows'); process.exit(2); } };
// Left out of a state's identity because they never change who comes home: presentation (events, idle text, audio
// delays, who has been met) and the questions that only buy information (asking Tobias or the captain something
// costs a transmission exactly like waiting does, and is searched as that).
const DROP = { events: 1, idle: 1, delay: 1, met: 1, knows: 1, t_appr: 1, t_vale: 1, t_else: 1, t_nell: 1, h_pos: 1, tideAnnounced: 1 };
function key(S) {       // 64-bit hash of the state, so millions of states fit in memory
  const str = JSON.stringify(S, (k, v) => DROP[k] ? undefined : v); let h1 = 0x811c9dc5, h2 = 0x1000193;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 + c, 2246822519) ^ (h2 >>> 13); }
  return (h1 >>> 0) * 4294967296 + (h2 >>> 0);
}
const ST1 = ['tob', 'ada', 'hal', 'nell'], ST2 = ['tob', 'life', 'ada', 'hal', 'nell'];

/* Hearing a line never hurts (it only opens replies), with one exception: the two lines whose wording depends on
   where the lamp is at the moment they come through (Ada at the mouth of the Gap, Ada reaching for the child).
   So everything else is heard as soon as it is ready, and those two are left as a choice of when to listen. */
const LAZY = { a_gap: 1, a_nell2: 1 };
function hear(S, st) { Story.pending(S, st); Story.deliver(S, st); Story.markHeard(S, st); }
function settle(S, sts) {
  let moved = true, guard = 0;
  while (moved && guard++ < 40) { moved = false;
    for (const st of sts) { if (LAZY[S.at[st]] && !S.heard[st]) continue; if (Story.pending(S, st).fresh) { hear(S, st); moved = true; } } }
  S.events = []; return S;
}
/* Replies that only buy information or comfort: each costs one transmission and changes nothing about who comes home,
   exactly like saying nothing, so the search covers them with "wait" and does not branch on them. */
const SAME_AS_WAITING = [
  'What do I need to know?', 'Which approach is safer?', 'How do I talk to the ferry captain?', 'Is anyone else out tonight?', 'Tobias. Nell is out here.',
  "What's your position and draught?", 'Nell, stay low in the boat.', 'Where is the lamp from where you are?', "I'm putting the lamp on the rocks beside you.",
  "The ferry Halcyon is near you.", "Keep pumping.", 'Captain. Tell me about the forward hold.', 'Which way is the water setting, Captain?',
  "I'm here, Nell.", 'Nell, hold on a little longer.', 'Tobias, which way does the water set tonight?'
];
const sameAsWaiting = t => SAME_AS_WAITING.some(p => t.startsWith(p));
function moves(S, sts, act2) {
  const out = [];
  for (const st of sts) if (LAZY[S.at[st]] && !S.heard[st] && Story.pending(clone(S), st).fresh) out.push(T => hear(T, st));
  if (!S.over) {
    out.push(T => { T.lamp = T.lamp === 'north' ? 'south' : 'north'; });
    for (const st of sts) Story.choices(clone(S), st).forEach((c, i) => { if (!sameAsWaiting(c.t)) out.push(T => { Story.choose(T, st, i); }); });
    if (!act2 || S.tick < Story.MAX2) out.push(T => { Story.wait(T); });
  }
  return out;
}

// ---- first half: collect every distinct way the storm can end ----
const seen1 = new Set(), finals1 = new Map(); let states1 = 0;
const stack = [settle(Story.create(), ST1)];
while (stack.length) {
  const S = stack.pop(); const k = key(S); if (seen1.has(k)) continue; seen1.add(k); states1++; capped(states1); if (states1 % 200000 === 0) console.error('  first half: ' + states1 + ' states, stack ' + stack.length);
  if (S.over || Story.canStandDown(S)) {       // the second half depends only on how the storm ended, the route Ada took and where the lamp was left
    const T = clone(S); const F = Story.finalize(T); T.events = [];
    const fk = [F.ada, F.hal, F.nell, F.mob, F.key, T.ada.route, T.lamp].join('|'); if (!finals1.has(fk)) finals1.set(fk, T);
  }
  for (const m of moves(S, ST1, false)) { const T = clone(S); m(T); stack.push(settle(T, ST1)); }
}

const good = n => n === 'ada' || n === 'beach' || n === 'drift';
const storm = new Map(); let clean1 = 0; const can = { okaforNeverOver: 0, nellHome: 0, wrenHome: 0, halcyonIn: 0 };
for (const T of finals1.values()) {
  const F = T.final, o = F.ada + '/' + F.hal + '/' + F.nell + (F.mob ? '/overboard' : '');
  storm.set(o, (storm.get(o) || 0) + 1);
  if (F.ada === 'home' && (F.hal === 'home' || F.hal === 'dawn') && !F.mob && good(F.nell)) clean1++;
  if (!F.mob && F.hal !== 'aground') can.okaforNeverOver++;
  if (good(F.nell)) can.nellHome++;
  if (F.ada === 'home') can.wrenHome++;
  if (F.hal === 'home') can.halcyonIn++;
}

// ---- second half from every one of them ----
let states2 = 0, finals2 = 0, clean2 = 0; const costs = new Map(); const best = new Map(); let cleanExample = null;
console.error('first half done: ' + states1 + ' states, ' + finals1.size + ' endings');
for (const T0 of finals1.values()) {
  const S0 = clone(T0); Story.startAct2(S0); settle(S0, ST2);
  const seen = new Set(), st2 = [S0];
  while (st2.length) {
    const S = st2.pop(); const k = key(S); if (seen.has(k)) continue; seen.add(k); states2++; capped(seen.size); if (states2 % 200000 === 0) console.error('  second half: ' + states2 + ' states');
    if (S.a2.life) {       // decided: the lamp's side is frozen and the lifeboat's run is spent. Give the player the benefit of every doubt left.
      const T = clone(S); if (T.a2.cases.petrel && !T.a2.petrel && !T.a2.cases.marker && T.tick < Story.MAX2) T.a2.petrel = 'warned';
      const f = Story.finalize2(T), A = T.a2, F = A.F, found = f.found, tg = f.target; finals2++;
      const c = [];
      if (A.cases.raft && !(found && tg === 'raft')) c.push("life: Wren's Luck's crew");
      if (f.mob === 'lost') c.push('life: Mr Okafor');
      if (F.ada === 'ferry' || F.ada === 'lost') c.push("vessel: Wren's Luck");
      if (F.hal === 'aground') c.push('vessel: Halcyon');
      if (f.petrel === 'reef') c.push('vessel: Petrel');
      if (!good(F.nell) && !(found && tg === 'marker')) c.push('Nell left on the marker until daylight');
      if (!c.length) { clean2++; if (!cleanExample) cleanExample = { storm: F, a2: { ...A, F: undefined }, f }; }
      const ck = c.slice().sort().join(' + ') || 'NOTHING'; costs.set(ck, (costs.get(ck) || 0) + 1);
      const lives = c.filter(x => x.startsWith('life')).length, b = best.get(F.key);
      if (!b || c.length < b.n || (c.length === b.n && lives < b.lives)) best.set(F.key, { n: c.length, lives, c: ck });
      continue;      // only the log is left: nothing after this changes who came home
    }
    for (const m of moves(S, ST2, true)) { const T = clone(S); m(T); st2.push(settle(T, ST2)); }
  }
}

console.log('first half: ' + states1 + ' states searched, ' + finals1.size + ' distinct endings of the storm');
console.log([...storm.keys()].sort().map(o => '   ' + o).join('\n'));
console.log('storm endings with nothing lost and nobody overboard: ' + clean1);
console.log('second half: ' + states2 + ' states searched, ' + finals2 + ' distinct finished nights');
console.log('cheapest possible night, by storm ending:'); for (const [k, v] of best) console.log('   ' + Story.TITLES[k] + ' -> ' + v.c);
console.log('finished nights with nothing lost: ' + clean2);
console.log('still possible in some run: ' + JSON.stringify(can));
const bad = [];
if (clean1) bad.push('a clean storm ending exists');
if (clean2) bad.push('a clean night exists: ' + JSON.stringify(cleanExample));
for (const k in can) if (!can[k]) bad.push('nobody can ever achieve: ' + k);
if (bad.length) { console.error('FAIL: ' + bad.join('; ')); process.exit(1); }
console.log('OK: no clean run exists, and every one of them can still be saved by giving something else up');
