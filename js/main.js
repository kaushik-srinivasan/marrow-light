/* MARROW LIGHT - game loop, radio, UI. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var scene = $('scene').getContext('2d'), dial = $('dial').getContext('2d'), scope = $('scope').getContext('2d'), portrait = $('portrait').getContext('2d'), stpanel = $('stpanel').getContext('2d');
  /* Size a canvas's pixel buffer to its on-screen size (capped), and return the scale from logical units. */
  function fit(cv, lw, lh, cap) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), cw = cv.clientWidth || lw;
    var w = Math.min(cap || 2560, Math.max(lw * 0.5, Math.round(cw * dpr))), h = Math.round(w * lh / lw);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return w / lw;
  }
  var ST = Story.STATIONS, KEYS1 = ['nell', 'tob', 'ada', 'hal'], KEYS2 = ['nell', 'tob', 'life', 'ada', 'hal'];
  function keys() { return G.S.act === 2 ? KEYS2 : KEYS1; }
  function maxTx() { return G.S.act === 2 ? Story.MAX2 : Story.MAX_TX; }
  var LOCK = 0.55;

  var G = {
    phase: 'title', S: Story.create(), pos: ST.tob.freq, lampX: Scene.NORTH_X,
    line: null, lockSt: null, lockT: 0, lostT: 0, readyAt: {}, shownFor: null, shownKey: '',
    flash: 0, nextFlash: 4, power: 1, dawn: 0, t: 0, last: 0, lastWord: null, endTimer: 0,
    reduce: false, toasts: [], hintT: 0, hinted: false, standing: false
  };
  window.__game = G; // handy for testing in the console

  // ---------- helpers ----------
  function signal(st) {
    var s = ST[st], w = s.width * (st === 'nell' && G.S.knows.nell ? 1.6 : 1);
    var d = Math.abs(G.pos - s.freq) / w, x = Math.max(0, 1 - d);
    return x * x * (3 - 2 * x);
  }
  function best() {
    var b = null, bs = 0;
    keys().forEach(function (k) { var s = signal(k); if (s > bs) { bs = s; b = k; } });
    return { st: b, s: bs };
  }
  function whoLabel(st) {
    if (G.S.act === 2 && st === 'nell') return G.S.a2.cases.marker ? Story.WHO.nell : G.S.a2.cases.petrel ? Story.WHO.petrel : 'THE WEAK BAND';
    return (st === 'nell' && G.S.met.nell) ? "NELL · A SKIFF, SOMEWHERE" : ST[st].who;
  }
  function lineLabel(L) { return (L.who ? Story.WHO[L.who] : whoLabel(L.st)) + (L.tele ? '  ·  BY TELEPRINTER' : ''); }
  function setSub(who, text, cls) {
    $('who').textContent = who || ' '; $('who').className = cls === 'you' ? 'you' : '';
    $('line').textContent = text || ''; $('line').className = cls === 'dim' ? 'dim' : '';
  }
  function toast(text, kind) {
    var el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = text;
    $('toast').appendChild(el);
    while ($('toast').children.length > 3) $('toast').removeChild($('toast').firstChild);
    setTimeout(function () { el.classList.add('out'); }, 6500);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 7400);
  }
  function drainEvents() {
    var S = G.S;
    while (S.events.length) {
      var e = S.events.shift();
      toast(e.text, e.kind === 'bad' ? 'bad' : e.kind === 'good' ? 'good' : '');
      if (e.kind === 'bad') Sound.horn(); else Sound.chime(e.kind === 'good');
    }
  }
  function syncDelays() {
    keys().forEach(function (k) { if (G.S.delay[k] > 0) { G.readyAt[k] = G.t + G.S.delay[k]; G.S.delay[k] = 0; } });
  }

  // ---------- HUD ----------
  function hud() {
    var S = G.S, MX = maxTx(), left = MX - S.tick, html = '';
    for (var i = 0; i < MX; i++) html += '<i' + (i < left ? '' : ' class="off"') + '></i>';
    $('lblgen').textContent = S.act === 2 ? 'HAND CRANK' : 'GENERATOR'; $('lbltide').textContent = S.act === 2 ? 'HARBOUR BAR' : 'SOUTH GAP';
    $('pips').innerHTML = html; $('pips').className = left <= 2 ? 'low' : '';
    var tide = $('tide');
    if (S.act === 2) {
      var A2 = S.a2;
      if (A2.life === 'never') { tide.textContent = 'SHUT · NO LAUNCH'; tide.className = 'shut'; }
      else if (A2.life) { tide.textContent = A2.life === 'found' ? 'LIFEBOAT HOME' : 'LIFEBOAT HOME, EMPTY'; tide.className = A2.life === 'found' ? '' : 'shut'; }
      else if (A2.commit != null) { tide.textContent = 'LIFEBOAT IS OUT'; tide.className = 'warn'; }
      else if (S.tick >= Story.BAR_TICK - 1) { tide.textContent = 'CLOSING · SEND HER NOW'; tide.className = 'warn'; }
      else { tide.textContent = 'OPEN · ' + (Story.BAR_TICK - S.tick) + ' LEFT'; tide.className = ''; }
    }
    else if (S.tick > Story.TIDE_TICK) { tide.textContent = 'CLOSED · LOW WATER'; tide.className = 'shut'; }
    else if (S.tick >= Story.TIDE_TICK - 1) { tide.textContent = 'TIDE DROPPING'; tide.className = 'warn'; }
    else { tide.textContent = 'OPEN'; tide.className = ''; }
    $('lampN').textContent = S.act === 2 ? '◀ FLASH NORTH' : '◀ NORTH'; $('lampS').textContent = S.act === 2 ? 'FLASH SOUTH ▶' : 'SOUTH ▶';
    $('standdown').textContent = S.act === 2 ? 'Close the log. Let the night end.' : 'Both ships are accounted for. End the watch.';
    $('lampN').classList.toggle('on', S.lamp === 'north'); $('lampS').classList.toggle('on', S.lamp === 'south');
    $('standdown').hidden = !(G.phase === 'play' && Story.canStandDown(S));
    $('wait').hidden = G.phase !== 'play' || S.over || (S.act === 2 && S.tick >= Story.MAX2);
    $('talk').hidden = !SpeechRec || G.phase !== 'play' || S.over;
    if (G.phase === 'play') Sound.generator(S.act === 2 ? -1 : left / MX);
  }

  // ---------- choices ----------
  function clearChoices() { $('choices').innerHTML = ''; G.shownFor = null; G.shownKey = ''; }
  function showChoices(st) {
    var cs = Story.choices(G.S, st), key = st + '|' + G.S.at[st] + '|' + cs.map(function (c) { return c.t; }).join('|');
    if (G.shownKey === key) return;
    clearChoices(); G.shownFor = st; G.shownKey = key;
    cs.forEach(function (c, i) {
      var b = document.createElement('button'); b.className = 'choice';
      b.innerHTML = '<kbd>' + (i + 1) + '</kbd>';
      b.appendChild(document.createTextNode('“' + c.t + '”'));
      b.onclick = function () { pick(st, i, c.t); };
      $('choices').appendChild(b);
    });
    // on short screens the replies can land below the fold: bring them into view
    var lastB = $('choices').lastChild;
    if (lastB && lastB.getBoundingClientRect && lastB.scrollIntoView && lastB.getBoundingClientRect().bottom > window.innerHeight - 4) lastB.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }
  function pick(st, i, text) {
    if (G.phase !== 'play' || G.line) return;
    if (!Story.choose(G.S, st, i)) return;
    Sound.transmit(); G.txT = G.t;
    clearChoices();
    setSub('YOU · MARROW LIGHT', '“' + text + '”', 'you');
    syncDelays();
    G.readyAt[st] = Math.max(G.readyAt[st] || 0, G.t + 1.5);
    G.lastWord = st;
    drainEvents(); hud();
    var sp = $('pips').children && $('pips').children[maxTx() - G.S.tick]; if (sp && sp.classList) sp.classList.add('spent');
  }
  function passTime() {
    if (G.phase !== 'play' || G.S.over) return;
    if (G.line) { skipLine(); }
    Story.wait(G.S); Sound.click(300);
    setSub('', G.S.act === 2 ? 'You turn the crank and say nothing. The night moves on.' : 'You say nothing. The generator coughs. The night moves on.', 'dim');
    G.lastWord = null; G.shownKey = '';
    drainEvents(); hud();
  }

  // ---------- answering aloud (optional) ----------
  var STOP = ' a an the i you is it to of and that this on in for your my me be are will '.split(' ');
  function words(s) { return s.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(function (w) { return w && STOP.indexOf(w) < 0; }); }
  /* Which reply did the player say? Returns an index, or -1 when it is not clear enough. */
  function matchChoice(heard, options) {
    var said = [].concat(heard).join(' '), hw = words(said), best = -1, bs = 0, second = 0;
    var num = { one: 0, first: 0, '1': 0, two: 1, second: 1, '2': 1, three: 2, third: 2, '3': 2 };
    if (hw.length <= 3) for (var k = 0; k < hw.length; k++) if (num[hw[k]] != null && num[hw[k]] < options.length && /^(option |number |reply )?(one|two|three|first|second|third|1|2|3)$/.test(said.toLowerCase().trim())) return num[hw[k]];
    options.forEach(function (o, i) {
      var ow = words(o), hit = 0;
      ow.forEach(function (w) { if (hw.indexOf(w) >= 0) hit++; });
      var sc = !ow.length ? 0 : (hit >= 2 || ow.length <= 2) ? hit / Math.min(ow.length, Math.max(hw.length, 2)) : hit / ow.length;
      if (sc > bs) { second = bs; bs = sc; best = i; } else if (sc > second) second = sc;
    });
    return (bs >= 0.34 && bs - second >= 0.12) ? best : -1;
  }
  G.match = matchChoice;
  /* How was it said? Uses only what the browser's speech recognition gives us: the words and how long they took.
     'lie' = the words claim something the lamp or the lifeboat is not doing. */
  function classifyTone(said, seconds, S) {
    var t = (said || '').toLowerCase(), n = words(t).length + 0.001, wps = seconds > 0.4 ? t.split(/\s+/).filter(Boolean).length / seconds : 0;
    var m = t.match(/\b(lamp|light|beam)\b[^.]{0,30}?\b(is|it's|its|already)\b[^.]{0,20}?\b(north|south)\b/) || t.match(/\b(north|south)\b[^.]{0,12}\b(is lit|is on)\b/);
    if (m) { var side = /north/.test(m[0]) ? 'north' : 'south'; if (side !== S.lamp) return 'lie'; }
    if (S.act === 2 && S.a2 && S.a2.commit == null && /\blifeboat\b[^.]{0,20}\b(is|'s)\b[^.]{0,12}\b(coming|on (its|her) way|out)\b/.test(t)) return 'lie';
    if (/\b(now|hurry|quick|quickly|immediately|fast|right now|go go|for god's sake|please please)\b/.test(t) || /!/.test(said || '') || wps > 3.3) return 'urgent';
    void n; return 'calm';
  }
  G.classify = classifyTone;
  function applyTone(st, kind) {
    var spk = (G.S.act === 2 && st === 'nell' && !G.S.a2.cases.marker) ? null : st, r = spk ? Story.tone(G.S, spk, kind) : null;
    $('who').textContent = 'YOU \u00b7 MARROW LIGHT \u00b7 HEARD AS ' + (kind === 'lie' ? 'NOT QUITE TRUE' : kind.toUpperCase());
    if (r) setTimeout(function () { toast(Story.STATIONS[spk].label + ': \u201c' + r + '\u201d', kind === 'lie' ? 'bad' : ''); }, 900);
    hud();
  }
  var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition, recog = null;
  function talkStart() {
    if (!SpeechRec || recog || G.phase !== 'play' || G.line || !G.shownFor) return;
    var st = G.shownFor, cs = Story.choices(G.S, st);
    if (!cs.length) return;
    try {
      var answered = false, spokeAt = Date.now();
      recog = new SpeechRec(); recog.lang = 'en-GB'; recog.interimResults = false; recog.maxAlternatives = 4;
      recog.onresult = function (e) {
        answered = true;
        var alts = []; for (var i = 0; i < e.results[0].length; i++) alts.push(e.results[0][i].transcript);
        var now = Story.choices(G.S, st), idx = (G.shownFor === st) ? matchChoice(alts, now.map(function (c) { return c.t; })) : -1;
        if (idx >= 0) { var kind = classifyTone(alts[0], (Date.now() - spokeAt) / 1000, G.S); toast('You said: \u201c' + alts[0] + '\u201d', 'good'); pick(st, idx, now[idx].t); applyTone(st, kind); }
        else toast('Heard \u201c' + alts[0] + '\u201d. Not sure which reply that was: say it again or use the buttons.', '');
      };
      recog.onerror = function (e) { answered = true; toast(e.error === 'not-allowed' ? 'Microphone blocked. The buttons work the same.' : 'Could not hear that. The buttons work the same.', ''); };
      recog.onend = function () { recog = null; $('talk').classList.remove('live'); if (!answered) toast('Did not catch that. Say it again, or use the buttons.', ''); };
      recog.start(); $('talk').classList.add('live'); Sound.click(660);
    } catch (err) { recog = null; $('talk').classList.remove('live'); toast('Speech input is not available here. The buttons work the same.', ''); }
  }
  function talkStop() { if (recog) { try { recog.stop(); } catch (err) {} } }

  // ---------- lines ----------
  function startLine(st, p) {
    Story.deliver(G.S, st);
    if (p.say && Sound.hasVoice(p.id)) p.text = p.say;      // a teleprinter line that has since been voiced: caption what is said
    var L = { st: st, id: p.id, text: p.text, t0: G.t, dur: Math.max(2, p.text.length * 0.06), started: false, spk: p.spk || st, who: p.who || null, tele: false };
    L.tele = !!p.tele && !Sound.hasVoice(p.id);     // lines without a voice file come by teleprinter
    G.line = L; clearChoices(); G.lostT = 0;
    setSub(lineLabel(L), '');
    Sound.speak(p.id, p.text, L.spk, { tele: L.tele,
      onStart: function (d) { L.dur = d; L.t0 = G.t; L.started = true; },
      onEnd: function () { if (G.line === L) endLine(); }
    });
    hud();
  }
  function endLine() {
    var L = G.line; if (!L) return;
    G.line = null;
    setSub(lineLabel(L), L.text);
    Story.markHeard(G.S, L.st);
    syncDelays(); drainEvents(); hud();
  }
  function skipLine() { if (G.line) { Sound.stop(); endLine(); } }
  function dropLine() { // tuned away mid-sentence: the line is not counted as heard
    Sound.stop(); G.line = null; setSub('', 'Signal lost.', 'dim');
  }

  // ---------- endings ----------
  function beginEnd(stoodDown) {
    if (G.phase !== 'play') return;
    G.phase = 'dying'; G.standing = stoodDown; clearChoices(); hud();
    if (G.line) { Sound.stop(); G.line = null; }
    if (stoodDown) toast(G.S.act === 2 ? 'You close the log.' : G.oneAct ? 'You bank the generator and wait for morning.' : 'You reach to bank the generator. It dies under your hand.', G.S.act === 2 || G.oneAct ? '' : 'bad');
    else { Sound.powerDown(); Sound.generator(-1); toast('The generator dies. The lamp holds on its last charge, pointing ' + G.S.lamp.toUpperCase() + '.', 'bad'); }
    setSub('', stoodDown ? 'The radio hums. Nothing more to say tonight.' : 'The dial goes dark under your hand.', 'dim');
    G.endTimer = G.t + (stoodDown ? 2.6 : 4.2);
  }
  function remember(key, k) { var f = getFound(key); if (f.indexOf(k) < 0) { f.push(k); try { localStorage.setItem(key, JSON.stringify(f)); } catch (e) {} } return f; }
  /* The generator is dead; the night is not over. */
  function startAct2() {
    var F = Story.finalize(G.S); remember('marrow.endings', F.key);
    Story.startAct2(G.S);
    G.phase = 'play'; G.line = null; G.lastWord = null; G.txT = null; G.shownIdle = null; G.readyAt = { tob: G.t + 3.2 }; G.lockT = 0;
    G.power = 0.8; G.act2T = G.t;
    Sound.powerUp(); Sound.generator(-1); Sound.ambience(0.5);
    clearChoices(); $('toast').innerHTML = '';
    toast('PART TWO \u00b7 THE LONG DARK \u00b7 02:10', 'bad'); Sound.motif('dark');
    toast('Hand-crank set: seven transmissions. The lamp can only flash. A new station is on the dial.', '');
    setSub('', 'You find the crank handle in the dark, and turn it.', 'dim');
    G.pos = ST.tob.freq;
    hud();
  }
  function showEnd() {
    var two = G.S.act === 2, F = two ? Story.finalize2(G.S) : Story.finalize(G.S);
    G.phase = 'end';
    var appEl = $('app'); if (appEl.classList) appEl.classList.add('ended');
    var sr = $('scene').getBoundingClientRect ? $('scene').getBoundingClientRect() : null;
    if (sr && sr.bottom && $('end').style.setProperty) $('end').style.setProperty('--sceneh', Math.round(sr.bottom) + 'px');
    var goodEnd = F.key === 'all' || F.key === 'breathing';
    Sound.powerUp(); Sound.ambience(0.3); Sound.weather(0); Sound.generator(-1); Sound.theme(true, goodEnd); Sound.motif(goodEnd ? 'dawn' : 'grey');
    G.goodEnd = goodEnd;
    var found = remember('marrow.endings', F.key), logs = two ? remember('marrow.logs', F.log) : getFound('marrow.logs');
    $('loglines').innerHTML = ''; $('endtitle').textContent = F.title; $('endtitle').className = ''; $('endsub').textContent = two ? F.logTitle : ''; $('endsub').className = '';
    $('endcount').textContent = ''; $('endbtns').hidden = true; $('skipend').hidden = false; $('endmap').hidden = true;
    $('credits').textContent = 'Created by Kaushik Srinivasan. Code written with an AI coding assistant; voices and sound by ElevenLabs (elevenlabs.io). Sea, rain and generator recordings: Joseph Sardin, BigSoundBank.com (CC0). Music: a short motif synthesised in the browser. Character portraits and scene paintings generated with Google Gemini image generation (AI Studio).';
    $('end').hidden = false; $('end').classList.remove('fade');
    G.epi = { lines: F.lines.slice(), i: -1, el: null, text: '', t0: 0, dur: 1, done: false, F: F, found: found, logs: logs, waitUntil: G.t + 2.2 };
  }
  function epiNext() {
    var E = G.epi; E.i++;
    if (E.el) E.el.className = 'old';
    if (E.i >= E.lines.length) { epiFinish(); return; }
    var id = E.lines[E.i]; E.text = Story.E[id];
    E.el = document.createElement('p'); $('loglines').appendChild(E.el);
    E.t0 = G.t; E.dur = Math.max(2.5, E.text.length * 0.055); E.playing = true;
    Sound.speak(id, E.text, 'tob', { tele: !Sound.hasVoice(id), soft: true,
      onStart: function (d) { E.dur = d; E.t0 = G.t; },
      onEnd: function () { if (G.epi === E && E.playing) { E.el.textContent = E.text; E.playing = false; E.waitUntil = G.t + 0.7; } }
    });
  }
  function epiFinish() {
    var E = G.epi; if (E.done) return; E.done = true; E.playing = false; Sound.stop();
    $('loglines').innerHTML = '';
    E.lines.forEach(function (id) { var p = document.createElement('p'); p.textContent = Story.E[id]; $('loglines').appendChild(p); });
    $('endtitle').className = 'show'; $('endsub').className = 'show'; Sound.motif(G.goodEnd ? 'stingGood' : 'stingGrey');
    $('endcount').textContent = 'The storm: ' + E.found.length + ' of 6 endings found  \u00b7  The log: ' + E.logs.length + ' of 5' + (E.F.nell === 'unheard' || E.F.nell === 'drift' ? '  ·  There was a fourth signal on the dial.' : '');
    endingsMap(E.found, E.F.key, E.logs, E.F.log);
    var ag = $('again'); if (ag.scrollIntoView) setTimeout(function () { try { ag.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }, 60);
    $('endbtns').hidden = false; $('skipend').hidden = true;
  }
  /* The six ways the night can end. Found ones show their name; the rest show a hint. */
  var ENDINGS = [
    ['all', 'Nobody lost. Not even the one nobody asked you about.'],
    ['breathing', 'Everyone alive, though not tidily.'],
    ['fourth', 'Two ships home, and a voice you never heard.'],
    ['promise', 'You found her. Then the lamp moved.'],
    ['reef', 'A captain who was never given a reason.'],
    ['wren', 'The sea takes its share.']
  ];
  var LOGENDS = [
    ['true', 'You had it all written down.'],
    ['kind', 'You let the log be gentle.'],
    ['keeper', 'One truth told, one burden taken.'],
    ['onerun', 'The lifeboat came home empty.'],
    ['hallam', 'You stayed on a channel after the captain stopped talking.']
  ];
  function endingsMap(found, current, logs, curLog) {
    var m = $('endmap'); m.innerHTML = '';
    function head(t) { var h = document.createElement('div'); h.className = 'maphead'; h.textContent = t; m.appendChild(h); }
    head('HOW THE STORM WENT');
    ENDINGS.forEach(function (e) {
      var got = found.indexOf(e[0]) >= 0, d = document.createElement('div');
      d.className = 'ending' + (got ? ' got' : '') + (e[0] === current ? ' now' : '');
      var t = document.createElement('b'); t.textContent = got ? Story.TITLES[e[0]] : '? ? ?';
      var h = document.createElement('span'); h.textContent = e[1];
      d.appendChild(t); d.appendChild(h); m.appendChild(d);
    });
    head('WHAT THE LOG SAYS');
    LOGENDS.forEach(function (e) {
      var got = (logs || []).indexOf(e[0]) >= 0, d = document.createElement('div');
      d.className = 'ending' + (got ? ' got' : '') + (e[0] === curLog ? ' now' : '');
      var t = document.createElement('b'); t.textContent = got ? Story.LOGS[e[0]] : '? ? ?';
      var h = document.createElement('span'); h.textContent = e[1];
      d.appendChild(t); d.appendChild(h); m.appendChild(d);
    });
    m.hidden = false;
  }
  function getFound(key) { try { return JSON.parse(localStorage.getItem(key || 'marrow.endings') || '[]'); } catch (e) { return []; } }

  // ---------- start / restart ----------
  function begin() {
    G.reduce = $('reduce').checked;
    Sound.init().then(function () {
      Sound.theme(false); Sound.powerUp(); Sound.ambience(0.5); Sound.weather(1);
      var keep = { reduce: G.reduce, t: G.t, last: G.last };
      var appEl2 = $('app'); if (appEl2.classList) appEl2.classList.remove('ended'); G.txT = null;
      G.S = Story.create(); G.phase = 'play'; G.pos = ST.tob.freq - 1.15; G.line = null; G.readyAt = { tob: G.t + 1.1 };   // a shade off frequency: your first act is to tune him in
      G.tuneHint = false;
      Sound.motif('open');
      G.lockT = 0; G.power = 1; G.dawn = 0; G.lastWord = null; G.epi = null; G.hintT = 0; G.hinted = false;
      G.reduce = keep.reduce;
      $('toast').innerHTML = ''; clearChoices(); setSub('', 'Static. Then a carrier wave, close by.', 'dim');
      $('title').classList.add('fade'); $('end').classList.add('fade');
      setTimeout(function () { $('title').hidden = true; if (G.phase !== 'end') $('end').hidden = true; }, 1200);
      hud();
    });
  }

  // ---------- frame ----------
  function frame(ms) {
    var now = ms / 1000, dt = Math.min(0.1, now - G.last || 0.016); G.last = now; G.t += dt;
    var S = G.S, b = best();

    // lamp easing
    var target = S.lamp === 'north' ? Scene.NORTH_X : Scene.SOUTH_X;
    G.lampX += (target - G.lampX) * (1 - Math.exp(-dt * 2.2));

    // lightning
    if (G.phase !== 'end' && G.phase !== 'title' || G.phase === 'title') {
      G.nextFlash -= dt;
      if (G.nextFlash <= 0 && G.dawn < 0.2) {
        G.nextFlash = 7 + Math.random() * 11; G.flash = 1;
        var str = 0.3 + Math.random() * 0.7;
        if (G.phase !== 'title') setTimeout(function () { Sound.thunder(str); }, 400 + Math.random() * 1400);
      }
    }
    G.flash *= Math.exp(-dt * 5);

    if (G.phase === 'play') {
      if (b.s >= LOCK) { if (G.lockSt === b.st) G.lockT += dt; else { G.lockSt = b.st; G.lockT = 0; } }
      else { G.lockSt = null; G.lockT = 0; }

      if (G.line) {
        var ls = signal(G.line.st);
        Sound.setTuning(ls, 1 - ls * 0.92, 300 + Math.abs(G.pos - ST[G.line.st].freq) * 260);
        if (G.line.started) {
          var n = Math.floor(G.line.text.length * Math.min(1, (G.t - G.line.t0) / Math.max(0.5, G.line.dur - 0.4)));
          if (ls > 0.3) $('line').textContent = G.line.text.slice(0, n);
          var weak = ls < 0.86, wl = lineLabel(G.line) + (weak ? '  \u00b7  WEAK SIGNAL, FINE-TUNE THE DIAL' : '');
          if ($('who').textContent !== wl) $('who').textContent = wl;
        }
        if (ls < 0.2) { G.lostT += dt; if (G.lostT > 0.7) dropLine(); } else G.lostT = 0;
        if (!G.tuneHint && G.line && G.line.id === 't_intro' && G.line.started && G.t - G.line.t0 > 1.3) { G.tuneHint = true; if (ls < 0.9) toast('He is breaking up. Nudge the dial (drag, or the arrow keys) until the voice clears.', ''); }
      } else {
        var near = b.st ? Math.abs(G.pos - ST[b.st].freq) : 9;
        Sound.setTuning(0, 1 - b.s * 0.7, 300 + near * 260);
        if (S.over) {
          // let the last reply come through, then the generator goes
          var lw = G.lastWord, p0 = lw ? Story.pending(S, lw) : null;
          if (lw && p0.fresh && signal(lw) >= LOCK && (G.readyAt[lw] || 0) < G.t + 3) {
            if (G.t >= (G.readyAt[lw] || 0)) { G.lastWord = null; startLine(lw, p0); }
          } else beginEnd(false);
        } else if (G.lockSt && G.lockT > 0.4) {
          var st = G.lockSt;
          if (G.t >= (G.readyAt[st] || 0)) {
            var p = Story.pending(S, st);
            if (p.fresh) startLine(st, p);
            else {
              showChoices(st);
              if (!$('choices').children.length && G.shownIdle !== st + S.tick + S.at[st]) {
                G.shownIdle = st + S.tick + S.at[st];
                setSub(whoLabel(st), p.wait && p.idle ? p.idle : 'Carrier wave only. Nothing new on this channel.', 'dim');
              }
            }
          }
        } else {
          if (G.shownFor) clearChoices();
          G.shownIdle = null;
          if (!G.lockSt && $('who').className !== 'you' && G.t > (G.subHold || 0)) {
            if (b.s > 0.08) setSub('', 'Something under the static...', 'dim');
            else if ($('line').className === 'dim') setSub('', 'Static.', 'dim');
          }
        }
        // (nudges)
        if (!G.hinted && S.at.tob !== 't_intro' && S.tick === 0 && !S.met.ada && !S.met.hal) {
          G.hintT += dt; if (G.hintT > 5) { G.hinted = true; toast('Drag the dial. There are other voices out there.', ''); }
        }
      }
    } else if (G.phase === 'dying') {
      Sound.setTuning(0, Math.max(0, (G.endTimer - G.t) / 4) * 0.5, 300);
      if (!G.standing) G.power += (0.18 - G.power) * (1 - Math.exp(-dt * 1.2));
      if (G.t >= G.endTimer) { if (G.S.act !== 2 && !G.oneAct) startAct2(); else showEnd(); }
    } else if (G.phase === 'end') {
      Sound.setTuning(1, 0.05, 300);
      G.dawn += (1 - G.dawn) * (1 - Math.exp(-dt * 0.22)); G.power += (1 - G.power) * (1 - Math.exp(-dt * 0.5));
      var E = G.epi;
      if (E && !E.done) {
        if (E.playing) { var k = Math.floor(E.text.length * Math.min(1, (G.t - E.t0) / Math.max(0.5, E.dur - 0.4))); E.el.textContent = E.text.slice(0, k); }
        else if (G.t >= E.waitUntil) epiNext();
      }
    } else { Sound.setTuning(0, 0, 300); }

    var sk = fit($('scene'), 960, 400); scene.setTransform(sk, 0, 0, sk, 0, 0);
    Scene.draw(scene, { strobe: G.phase === 'play' && S.act === 2, t: G.t, dt: dt, S: S, lampX: G.lampX, flash: G.flash, reduceFlash: G.reduce, power: G.power, dawn: G.dawn, noFrame: G.noFrame, tx: G.txT == null ? null : G.t - G.txT });
    $('onair').classList.toggle('live', G.txT != null && G.t - G.txT < 1.5);
    drawDial(b); drawScope(b, dt); drawPortrait(b);
    $('sig').style.width = Math.round((G.line ? signal(G.line.st) : b.s) * 100) + '%';
    requestAnimationFrame(frame);
  }

  // ---------- dial + scope ----------
  function drawPortrait(b) {
    var cv = $('portrait'), who = null, sig = 0, talk = false;
    fit(cv, 120, 140, 480);
    if (G.phase === 'play') {
      if (G.line) { who = G.line.spk; sig = signal(G.line.st); talk = G.line.started && !G.line.tele; }
      else if (b.st && b.s > 0.06) { who = b.st; sig = b.s; }
      if (G.S.act === 2) { if (!G.line && who === 'nell' && !G.S.a2.cases.marker) who = 'unknown'; }
      else if (who === 'nell' && !G.S.met.nell) who = 'unknown';
    } else if (G.phase === 'end') { who = 'tob'; sig = 1; talk = !!(G.epi && G.epi.playing); }
    Portraits.draw(portrait, cv.width, cv.height, who, G.t, talk, sig);
    var pv = $('stpanel'); if (pv.clientWidth !== 0) { fit(pv, 200, 120, 800); Portraits.panel(stpanel, pv.width, pv.height, who, G.t, sig, G.S); }
  }
  function drawDial(b) {
    var dk = fit($('dial'), 960, 84); dial.setTransform(dk, 0, 0, dk, 0, 0);
    var g = dial, W = 960, H = 84, x, i, lit = G.phase === 'dying' || G.phase === 'end' ? Math.max(0.15, G.power) : 1;
    var bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, shade('#3b2a10', lit)); bg.addColorStop(0.5, shade('#6a4a17', lit)); bg.addColorStop(1, shade('#2a1d0b', lit));
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    for (i = 0; i <= 100; i++) {
      x = 30 + i * 9; var major = i % 10 === 0, mid = i % 5 === 0;
      g.fillStyle = 'rgba(255,231,181,' + (major ? 0.9 : mid ? 0.6 : 0.3) * lit + ')';
      g.fillRect(x - 0.5, 44, 1.5, major ? 22 : mid ? 15 : 9);
      if (major) { g.font = '600 12px ui-monospace, Consolas, monospace'; g.fillText(String(2000 + i * 4), x, 80); }
    }
    g.font = '600 10px ui-monospace, Consolas, monospace'; g.fillStyle = 'rgba(255,231,181,' + 0.45 * lit + ')';
    g.textAlign = 'left'; g.fillText('kHz  ·  MARINE BAND', 30, 14); g.textAlign = 'center';
    // pencilled labels for stations already heard
    keys().forEach(function (k) {
      if (!G.S.met[k]) return;
      var sx = 30 + ST[k].freq * 9;
      g.save(); g.translate(sx, 30); g.rotate(-0.06);
      g.fillStyle = 'rgba(240,232,214,' + 0.92 * lit + ')'; var w = ST[k].label.length * 7.4 + 12; g.fillRect(-w / 2, -13, w, 16);
      g.fillStyle = '#2a2a33'; g.font = 'italic 600 11px Georgia, serif'; g.fillText(ST[k].label, 0, -1); g.restore();
    });
    // needle
    x = 30 + G.pos * 9;
    // tuning eye: a green fan that closes as the signal locks, like the valve sets had
    var eyeS = G.line ? signal(G.line.st) : b.s, ex = 930, ey = 20, open = (1 - eyeS) * 1.35 + 0.05;
    g.fillStyle = '#04120b'; g.beginPath(); g.arc(ex, ey, 13, 0, 6.3); g.fill();
    g.fillStyle = 'rgba(125,255,184,' + (0.55 + 0.4 * eyeS) * lit + ')'; g.beginPath(); g.moveTo(ex, ey); g.arc(ex, ey, 12, Math.PI / 2 + open, Math.PI / 2 - open + 6.283); g.closePath(); g.fill();
    g.fillStyle = '#04120b'; g.beginPath(); g.arc(ex, ey, 3.2, 0, 6.3); g.fill();
    g.strokeStyle = 'rgba(232,190,120,' + 0.6 * lit + ')'; g.lineWidth = 1; g.beginPath(); g.arc(ex, ey, 13.5, 0, 6.3); g.stroke();
    // the band lights up for a moment when you transmit
    var txp = G.txT != null ? Math.max(0, 1 - (G.t - G.txT) / 1.2) : 0;
    if (txp > 0) { g.fillStyle = 'rgba(255,120,90,' + 0.22 * txp + ')'; g.fillRect(0, 0, W, H); }
    var glow = g.createRadialGradient(x, 50, 2, x, 50, 60); glow.addColorStop(0, 'rgba(255,90,60,' + (0.22 + 0.4 * b.s) * lit + ')'); glow.addColorStop(1, 'rgba(255,90,60,0)');
    g.fillStyle = glow; g.fillRect(x - 60, 0, 120, H);
    g.fillStyle = shade('#ff5a3c', Math.max(0.4, lit)); g.fillRect(x - 1.5, 40, 3, H - 44);
    g.beginPath(); g.moveTo(x - 7, 36); g.lineTo(x + 7, 36); g.lineTo(x, 46); g.fill();
  }
  function shade(hex, k) {
    var p = parseInt(hex.slice(1), 16);
    return 'rgb(' + Math.floor((p >> 16) * k) + ',' + Math.floor(((p >> 8) & 255) * k) + ',' + Math.floor((p & 255) * k) + ')';
  }
  var scopePh = 0;
  function drawScope(b, dt) {
    var g = scope, W = 150, H = 40, s = G.line ? signal(G.line.st) : b.s, talking = G.line && G.line.started;
    g.fillStyle = 'rgba(6,16,12,0.5)'; g.fillRect(0, 0, W, H);
    scopePh += dt * 9;
    g.strokeStyle = 'rgba(125,255,184,' + (G.phase === 'end' || G.phase === 'title' ? 0.25 : 0.9) + ')'; g.lineWidth = 1.3; g.beginPath();
    for (var x = 0; x <= W; x += 3) {
      var car = Math.sin(x * 0.16 + scopePh) * s * (talking ? 6 + 8 * Math.abs(Math.sin(G.t * 9 + x * 0.05) * Math.sin(G.t * 3.1)) : 5);
      var y = H / 2 + car + (Math.random() - 0.5) * 20 * (1 - s) * (G.phase === 'play' ? 1 : 0.15);
      if (x) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke();
  }

  // ---------- input ----------
  function setPos(p) { G.pos = Math.max(0, Math.min(100, p)); }
  var dragging = false;
  function dialX(e) { var r = $('dial').getBoundingClientRect(); return ((e.clientX - r.left) / r.width * 960 - 30) / 9; }
  $('band').addEventListener('pointerdown', function (e) { dragging = true; $('band').setPointerCapture(e.pointerId); setPos(dialX(e)); });
  $('band').addEventListener('pointermove', function (e) { if (dragging) setPos(dialX(e)); });
  $('band').addEventListener('pointerup', function () { dragging = false; });
  $('band').addEventListener('pointercancel', function () { dragging = false; });
  $('band').addEventListener('wheel', function (e) { e.preventDefault(); setPos(G.pos + (e.deltaY > 0 ? 0.5 : -0.5)); }, { passive: false });

  function setLamp(side) {
    if (G.phase !== 'play' || G.S.lamp === side) return;
    G.S.lamp = side; Sound.lever(); G.shownKey = ''; hud();
  }
  $('lampN').onclick = function () { setLamp('north'); };
  $('lampS').onclick = function () { setLamp('south'); };
  $('wait').onclick = passTime;
  $('talk').addEventListener('pointerdown', function (e) { e.preventDefault(); talkStart(); });
  $('talk').addEventListener('pointerup', talkStop); $('talk').addEventListener('pointerleave', talkStop);
  document.addEventListener('keyup', function (e) { if (e.key === 'v' || e.key === 'V') talkStop(); });
  $('standdown').onclick = function () { beginEnd(true); };
  $('sub').onclick = function () { if (G.phase === 'play') skipLine(); };
  $('begin').onclick = begin;
  $('again').onclick = begin;
  $('skipend').onclick = function () { if (G.epi) epiFinish(); };
  $('mute').onclick = toggleMute;
  function toggleMute() { var m = !Sound.isMuted(); Sound.setMuted(m); $('mute').textContent = m ? 'SOUND OFF' : 'SOUND ON'; }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
    if (G.phase === 'title') { if (e.key === 'Enter') begin(); return; }
    if (G.phase === 'end') { if (e.key === ' ') { e.preventDefault(); if (G.epi && !G.epi.done) epiFinish(); } return; }
    if (G.phase !== 'play') return;
    var step = e.shiftKey ? 0.12 : 0.45;
    if (e.key === 'ArrowLeft') { setPos(G.pos - step); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { setPos(G.pos + step); e.preventDefault(); }
    else if ((e.key === 'v' || e.key === 'V') && !e.repeat) talkStart();
    else if (e.key === 'l' || e.key === 'L') setLamp(G.S.lamp === 'north' ? 'south' : 'north');
    else if (e.key === ' ') { e.preventDefault(); skipLine(); }
    else if (e.key >= '1' && e.key <= '4') { var bt = $('choices').children[+e.key - 1]; if (bt) bt.click(); }
  });

  // ---------- boot ----------
  var f = getFound();
  $('found').textContent = f.length ? 'Endings found so far: the storm ' + f.length + ' of 6, the log ' + getFound('marrow.logs').length + ' of 5' : 'Captions are always on.';
  try { if (/[?&]act=1\b/.test(location.search)) G.oneAct = true; } catch (e) {}
  hud();
  requestAnimationFrame(frame);
})();
