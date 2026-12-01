// Headless smoke test of the real game loop (js/main.js) against a stub DOM and stub audio.
// Plays scripted runs through the actual UI code paths. No browser needed.  node tools/smoke.mjs
import { createRequire } from 'module';
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const noop = new Proxy(function () {}, { get: () => noop, apply: () => noop, set: () => true });
class El {
  constructor(id) {
    this.id = id; this.children = []; this.className = ''; this.textContent = ''; this.hidden = false; this.style = {}; this.checked = false; this._h = {}; this.parentNode = null;
    const self = this;
    this.classList = {
      add: c => { if (!self.className.split(' ').includes(c)) self.className += ' ' + c; },
      remove: c => { self.className = self.className.split(' ').filter(x => x !== c).join(' '); },
      toggle: (c, on) => on ? self.classList.add(c) : self.classList.remove(c),
      contains: c => self.className.split(' ').includes(c)
    };
  }
  set innerHTML(v) { this._html = v; if (v === '') { this.children = []; this.textContent = ''; } }
  get innerHTML() { return this._html || ''; }
  get firstChild() { return this.children[0]; }
  appendChild(c) { if (c instanceof El) { c.parentNode = this; this.children.push(c); } else this.textContent += c.text; return c; }
  removeChild(c) { this.children = this.children.filter(x => x !== c); }
  addEventListener(k, f) { this._h[k] = f; }
  click() { if (this.onclick) this.onclick(); }
  getContext() { return noop; }
  getBoundingClientRect() { return { left: 0, width: 960 }; }
  setPointerCapture() {}
}
function makeGame(twoActs) {
  const els = {}; let now = 0; const speaking = { cur: null }; let raf = null; const keyH = {};
  const document = {
    getElementById: id => els[id] || (els[id] = new El(id)), createElement: () => new El(),
    createTextNode: t => ({ text: t }), addEventListener: (k, f) => { keyH[k] = f; }
  };
  const Sound = new Proxy({
    init: () => ({ then: f => f() }), isMuted: () => false, hasVoices: () => false, speaking: () => !!speaking.cur,
    speak(id, text, st, o) { const d = Math.max(1, text.length * 0.05); speaking.cur = { id, end: now + d, o }; if (o.onStart) o.onStart(d); return {}; },
    stop() { speaking.cur = null; }
  }, { get: (t, k) => t[k] || (() => {}) });
  const store = {};
  const win = {
    document, Sound, console, Math, JSON,
    localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
    requestAnimationFrame: f => { raf = f; }, setTimeout: () => 0, clearTimeout: () => {}
  };
  win.window = win; win.Story = require('../js/story.js');
  vm.createContext(win);
  for (const f of ['scene.js', 'portraits.js', 'main.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), win, { filename: f });
  const G = win.__game, $ = document.getElementById;
  G.oneAct = !twoActs;     // the original tests cover the storm on its own
  const api = {
    G, $, Story: win.Story,
    step(sec) {
      const n = Math.ceil(sec * 30);
      for (let i = 0; i < n; i++) {
        now += 1 / 30; const f = raf; raf = null; f(now * 1000);
        if (speaking.cur && now >= speaking.cur.end) { const c = speaking.cur; speaking.cur = null; if (c.o.onEnd) c.o.onEnd(); }
      }
    },
    tune(st) { G.pos = win.Story.STATIONS[st].freq; api.step(1); },
    lamp(side) { $(side === 'south' ? 'lampS' : 'lampN').click(); },
    hear(max = 60) { let t = 0, idle = 0; while ((G.line || !$('choices').children.length) && t < max) { api.step(0.5); t += 0.5; idle = G.line ? 0 : idle + 1; if (idle > 6) break; } },
    say(st, needle) {
      api.tune(st); api.hear();
      const b = $('choices').children.find(c => c.textContent.includes(needle));
      if (!b) throw new Error('no choice "' + needle + '" on ' + st + ' at ' + G.S.at[st] + '; have: ' + $('choices').children.map(c => c.textContent).join(' | ') + '; sub: ' + $('line').textContent);
      b.click(); api.step(2); api.hear(); return $('who').textContent + ': ' + $('line').textContent;
    },
    key(k, shift) { keyH.keydown({ key: k, shiftKey: !!shift, preventDefault() {} }); },
    finish() {
      let t = 0; while (G.phase !== 'end' && t < 60) { api.step(0.5); t += 0.5; }
      t = 0; while (!(G.epi && G.epi.done) && t < 200) { api.step(0.5); t += 0.5; }
      return $('endtitle').textContent;
    }
  };
  $('begin').click(); api.step(0.2);
  return api;
}
const assert = (c, m) => { if (!c) throw new Error('ASSERT ' + m); };
const runs = {
  'the old perfect run: all hands, but a man went over the rail while the ferry waited'(g) {
    g.tune('tob'); g.hear(); assert(g.G.S.at.tob === 't_menu', 'intro heard');
    g.tune('nell'); g.hear(); assert(g.G.S.nell.found, 'nell found');
    g.$('lampS').click(); assert(g.G.S.lamp === 'south', 'lamp south');
    g.say('ada', 'South Gap'); g.say('hal', 'hold offshore'); g.say('hal', 'Three crew');
    g.say('ada', 'child adrift'); g.say('tob', 'Which approach');
    g.tune('ada'); g.hear(); assert(g.G.S.nell.done === 'ada', 'nell aboard: ' + g.G.S.at.ada);
    g.key('l'); assert(g.G.S.lamp === 'north', 'L key flips lamp');
    g.say('hal', 'Come in'); g.$('wait').click(); g.step(1); g.$('wait').click(); g.step(1);
    assert(!g.$('standdown').hidden, 'stand down offered'); g.$('standdown').click();
    assert(g.G.S.hal.mob === true && g.G.bf.over === 1, 'holding the ferry offshore put a man in the water, and it was shown');
    assert(g.G.bf.nell === 1, 'the lamp finding Nell was shown');
    assert(g.finish() === 'ALL HANDS BUT ONE', 'title ' + g.$('endtitle').textContent);
    assert(g.G.S.final.mob === true && g.G.S.final.lines.indexOf('e_hal_mob') === 3, 'the log says who paid: ' + g.G.S.final.lines.join(','));
    assert(g.$('loglines').children.length === 6 && !g.$('endbtns').hidden, 'epilogue complete');
  },
  'ferry straight in: nobody goes overboard, and the Gap goes dark on the skiff'(g) {
    g.tune('tob'); g.hear(); g.tune('nell'); g.hear(); assert(g.G.S.nell.found, 'nell found');
    g.say('hal', 'Come in'); assert(g.G.S.tick === 1 && g.G.S.hal.mode === 'approach', 'ferry called in on the first transmission');
    g.say('ada', 'South Gap'); assert(g.$('tide').textContent.indexOf('EBB RACING') >= 0, 'the gauge warns that the ebb is racing: ' + g.$('tide').textContent);
    g.tune('tob'); g.$('wait').click(); g.step(1);       // stay off Ada's channel: she must not reach the mouth while the lamp is north
    assert(g.G.S.tick === 3 && g.G.S.hal.done === 'home' && g.G.S.hal.mob === false, 'ferry in by the third, nobody over the rail');
    assert(g.G.S.nell.wrecked && g.G.S.nell.done === 'marker' && g.G.S.at.nell === 'n_gone', 'the skiff was lost while the lamp was north: ' + JSON.stringify(g.G.S.nell));
    g.step(1); assert(g.G.bf.wreck === 1 && !g.G.bf.over, 'the wreck was shown, and no man-overboard');
    g.tune('nell'); g.step(2); assert(!g.$('choices').children.length, 'nothing more on her channel');
    g.lamp('south'); g.say('ada', 'holding the lamp');
    assert(!g.$('standdown').hidden, 'stand down offered'); g.$('standdown').click();
    assert(g.finish() === 'A PROMISE ON THE RADIO', 'title ' + g.$('endtitle').textContent);
  },
  'lamp held south through the ebb: Nell walks up the beach, and the ferry loses a man'(g) {
    g.tune('tob'); g.hear(); g.tune('nell'); g.hear(); g.lamp('south');
    g.say('hal', 'hold offshore'); g.say('hal', 'Three crew'); g.say('ada', 'South Gap');
    assert(g.G.S.tick === 3 && g.G.S.hal.mob === true && !g.G.S.nell.done, 'man overboard at the third; Nell still needs the lamp');
    g.$('wait').click(); g.step(1); g.say('ada', 'holding the lamp');
    assert(g.G.S.tick === 5 && g.G.S.ada.done === 'home', 'trawler through on the fifth: ' + g.G.S.tick);
    assert(g.G.S.nell.safe && g.G.S.nell.done === 'beach', 'she is ashore once the tide is out: ' + JSON.stringify(g.G.S.nell));
    g.lamp('north'); g.say('hal', 'Come in'); g.$('wait').click(); g.step(1); g.$('wait').click(); g.step(1);
    assert(g.G.S.hal.done === 'home', 'ferry in afterwards: ' + g.G.S.hal.done); g.$('standdown').click();
    assert(g.finish() === 'EVERYONE BREATHING', 'title ' + g.$('endtitle').textContent);
    assert(g.G.S.final.lines.join(',') === 'e_open,e_ada_home,e_hal_home,e_hal_mob,e_nell_beach,e_t_count', 'log: ' + g.G.S.final.lines.join(','));
  },
  'silence: generator runs out'(g) {
    g.tune('tob'); g.hear();
    for (let i = 0; i < 9; i++) { g.$('wait').click(); g.step(0.6); }
    assert(g.G.S.over, 'over'); assert(g.finish() === "WREN'S LUCK", 'title ' + g.$('endtitle').textContent);
  },
  'ferry first, fourth signal missed'(g) {
    g.tune('tob'); g.hear(); g.say('hal', 'Come in'); g.say('ada', 'South Gap');
    g.tune('tob'); g.$('wait').click(); g.step(1); assert(g.G.S.hal.done === 'home', 'halcyon home ' + JSON.stringify(g.G.S.hal));
    g.$('lampS').click(); g.say('ada', 'holding the lamp'); assert(g.G.S.ada.done === 'home', 'ada home');
    g.$('standdown').click(); assert(g.finish() === 'THE FOURTH SIGNAL', 'title ' + g.$('endtitle').textContent);
  },
  'ordered about: north reef, last word then blackout'(g) {
    g.tune('tob'); g.hear(); g.$('lampS').click();
    g.say('hal', 'hold offshore'); g.say('hal', "That's an order"); g.say('ada', 'South Gap');
    g.say('tob', 'Which approach'); g.say('ada', 'holding the lamp'); assert(g.G.S.hal.done === 'aground', 'aground ' + JSON.stringify(g.G.S.hal));
    g.say('tob', 'ferry captain'); g.say('tob', 'anyone else'); assert(g.G.S.knows.nell, 'hint');
    for (let i = 0; i < 3; i++) { g.$('wait').click(); g.step(1); }
    assert(g.G.S.over, 'over at ' + g.G.S.tick); assert(g.finish() === 'THE NORTH REEF', 'title ' + g.$('endtitle').textContent);
  },
  'tuning away drops the line; skip, arrows, escort, restart'(g) {
    g.tune('tob'); g.step(5.5); assert(g.G.line, 'intro playing'); g.G.pos = 50; g.step(2); assert(!g.G.line && g.G.S.at.tob === 't_intro', 'line dropped unheard');
    g.tune('tob'); g.step(1); assert(g.G.line, 'intro replays'); g.key(' '); assert(g.G.S.at.tob === 't_menu', 'space skips');
    for (let i = 0; i < 62; i++) g.key('ArrowRight'); assert(Math.abs(g.G.pos - 57.9) < 0.5, 'arrow tuning ' + g.G.pos);
    g.say('ada', 'Go north'); g.$('wait').click(); g.step(1); g.say('ada', 'Halcyon is near');
    g.say('hal', 'hold offshore'); g.say('hal', 'Three crew'); g.say('hal', 'take her crew'); assert(g.G.S.ada.done === 'ferry', 'escort');
    g.say('hal', 'Come in'); g.$('wait').click(); g.step(1); g.$('wait').click(); g.step(1);
    assert(g.G.S.over, 'out of fuel at ' + g.G.S.tick); assert(g.finish() === 'A PROMISE ON THE RADIO' || g.$('endtitle').textContent, 'ended');
    g.$('again').click(); g.step(1); assert(g.G.phase === 'play' && g.G.S.tick === 0 && g.$('choices').children.length === 0, 'restart');
    g.tune('tob'); g.hear(); assert(g.G.S.at.tob === 't_menu', 'second run intro');
  }
};
runs['push-to-talk matching picks the right reply or refuses'] = function (g) {
  const m = g.G.match, o = ["Because the lighthouse says so. That's an order.", 'Three crew, failing pumps, ten minutes to clear the Gap. Then the lamp is yours.', "Please, Captain. They'll drown."];
  assert(m(['three crew failing pumps ten minutes'], o) === 1, 'numbers');
  assert(m(['please captain they will drown'], o) === 2, 'plead');
  assert(m(["that's an order"], o) === 0, 'order');
  assert(m(['option two'], o) === 1 && m(['three'], o) === 2, 'by number');
  assert(m(['what a lovely evening'], o) === -1, 'nonsense refused');
  assert(m(['take the south gap'], ['Take the South Gap. The lamp will be on it.', 'Go north. The Channel is safer.']) === 0, 'south');
  assert(m(['go north'], ['Take the South Gap. The lamp will be on it.', 'Go north. The Channel is safer.']) === 1, 'north');
};
const TWO = {
  "two acts: all hands but one, then the keeper's log"(g) {
    g.tune('tob'); g.hear(); g.tune('nell'); g.hear(); g.lamp('south');
    g.say('ada', 'South Gap'); g.say('hal', 'hold offshore'); g.say('hal', 'Three crew');
    g.say('ada', 'child adrift'); g.say('tob', 'Which approach'); g.tune('ada'); g.hear();
    g.lamp('north'); g.say('hal', 'Come in'); g.$('wait').click(); g.step(1); g.$('wait').click(); g.step(1);
    g.$('standdown').click(); g.step(8);
    assert(g.G.S.act === 2 && g.G.phase === 'play', 'act 2 started: ' + g.G.phase);
    assert(Object.keys(g.G.S.a2.cases).sort().join() === 'mob,petrel', 'cases ' + Object.keys(g.G.S.a2.cases));
    assert(g.$('lblgen').textContent === 'HAND CRANK' && /pips|/.test(''), 'hud relabelled');
    g.tune('tob'); g.hear(); assert(g.G.S.at.tob === 't2_menu', 'briefing + Nell heard, at ' + g.G.S.at.tob);
    g.say('tob', 'Put Nell on'); assert(g.G.S.a2.datum === 'good', 'datum from Nell');
    g.say('life', 'man overboard'); assert(g.G.S.tick === 1, 'telling the lifeboat who is free: tick ' + g.G.S.tick);
    g.lamp('south'); g.say('life', 'Steer for my flashes'); assert(g.G.S.a2.commit === 2 && g.G.S.a2.quality === 'good', 'committed');
    g.say('nell', 'turn round now'); g.tune('tob'); g.$('wait').click(); g.step(1);
    assert(g.G.S.a2.life === 'found', 'lifeboat found him: ' + g.G.S.a2.life);
    g.lamp('north'); g.tune('life'); g.hear();
    g.say('tob', 'All of it'); g.say('tob', 'I gave the order'); g.tune('tob'); g.hear();
    assert(g.G.S.a2.logDone && !g.$('standdown').hidden, 'log closed');
    g.$('standdown').click();
    assert(g.G.bf.launch === 1, 'the lifeboat launch was shown');
    assert(g.finish() === 'ALL HANDS BUT ONE', 'storm title ' + g.$('endtitle').textContent);
    assert(g.G.S.final2.mob === 'life' && g.G.S.final2.petrel === 'reef', 'one lamp: the flashes that brought the lifeboat to him took the yacht onto the reef: ' + g.G.S.final2.mob + ' ' + g.G.S.final2.petrel);
    assert(g.$('endsub').textContent === "THE KEEPER'S LOG", 'log title ' + g.$('endsub').textContent);
    assert(g.$('loglines').children.length === 7, 'epilogue lines ' + g.$('loglines').children.length);
  },
  'two acts: silence, then silence again (one run, never sent)'(g) {
    g.tune('tob'); g.hear(); for (let i = 0; i < 9; i++) { g.$('wait').click(); g.step(0.6); }
    g.step(8); assert(g.G.S.act === 2, 'act 2');
    g.tune('tob'); g.hear();
    for (let i = 0; i < 7; i++) { g.$('wait').click(); g.step(0.6); }
    assert(g.G.S.a2.life === 'never' && g.G.S.tick === 7 && g.$('wait').hidden, 'bar closed, crank spent: ' + g.G.S.a2.life + ' ' + g.G.S.tick);
    g.tune('tob'); g.hear(); g.say('tob', 'All of it'); g.tune('tob'); g.hear();
    assert(g.G.S.a2.logDone, 'log can still be closed with no crank left');
    g.$('standdown').click(); g.finish();
    assert(g.$('endsub').textContent === 'ONE RUN', 'log title ' + g.$('endsub').textContent);
    g.$('again').click(); g.step(1); assert(g.G.S.act === 1 && g.G.S.tick === 0 && g.$('lblgen').textContent === 'GENERATOR', 'restart is a clean act 1');
  }
};
runs['spoken tone: calm, urgent, or not quite true'] = function (g) {
  const c = g.G.classify, S = g.G.S;
  assert(c('three crew failing pumps ten minutes then the lamp is yours', 4.5, S) === 'calm', 'calm');
  assert(c('captain hold offshore now hurry', 2.0, S) === 'urgent', 'urgent by word');
  assert(c('take the south gap the lamp will be on it', 1.6, S) === 'urgent', 'urgent by pace');
  S.lamp = 'south'; assert(c('the lamp is on the north channel come in', 4, S) === 'lie', 'lie about the lamp');
  S.lamp = 'north'; assert(c('the lamp is on the north channel come in', 4, S) === 'calm', 'true statement');
  S.hal.mode = 'holding'; S.hal.holdUntil = 5; const r = g.Story.tone(S, 'hal', 'calm'); assert(r && S.hal.holdUntil === 6, 'calm buys time with Vale');
  const t0 = S.hal.trust; g.Story.tone(S, 'hal', 'lie'); assert(S.hal.trust === t0 - 1, 'a spoken lie costs trust');
  assert(g.Story.tone(S, 'nell', 'urgent').indexOf('scared') > 0 && g.Story.tone(S, 'xyz', 'calm') === null, 'reactions');
};
let fail = 0;
for (const [name, fn] of Object.entries(runs)) {
  const g = makeGame();
  try { fn(g); console.log('PASS', name, '->', g.$('endtitle').textContent || '(n/a)'); }
  catch (e) { fail++; console.log('FAIL', name, '\n   ', e.message.slice(0, 700)); }
}
for (const [name, fn] of Object.entries(TWO)) {
  const g = makeGame(true);
  try { fn(g); console.log('PASS', name, '->', g.$('endtitle').textContent + ' / ' + g.$('endsub').textContent); }
  catch (e) { fail++; console.log('FAIL', name, '\n   ', e.message.slice(0, 900)); }
}
process.exit(fail ? 1 : 0);
