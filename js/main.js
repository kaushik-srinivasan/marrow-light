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
    line: null, lockSt: null, lockT: 0, lostT: 0, readyAt: {}, shownFor: null, shownKey: '', bf: {}, beatQ: [], beat: null, seekTo: null, coach: null,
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
  function lineLabel(L) { return (L.who ? Story.WHO[L.who] : whoLabel(L.st)) + (L.tele ? (L.read ? '  ·  TELEPRINTER, READ BACK' : '  ·  BY TELEPRINTER') : ''); }
  function setSub(who, text, cls) {
    $('who').textContent = who || ' '; $('who').className = cls === 'you' ? 'you' : '';
    $('line').textContent = text || ''; $('line').className = cls === 'dim' ? 'dim' : ''; if ($('line').style) $('line').style.fontSize = ''; fitLen = -1;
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

  /* A long speech is shown a few sentences at a time while it is being spoken (the whole line is shown once it ends). */
  function windowed(text, n) {
    var shown = text.slice(0, n); if (shown.length < 170) return shown;
    var cut = -1, re = /[.!?\u2026]["'\u201d]?\s+/g, m, lim = shown.length - 95;
    while ((m = re.exec(shown)) && m.index < lim) cut = m.index + m[0].length;
    return cut > 0 ? '\u2026 ' + shown.slice(cut) : shown;
  }
  /* Desktop: the caption box has a fixed height; a long message is stepped down in size until it fits (never below 13px). */
  var fitLen = -1;
  function fitLine(force) {
    var el = $('line'), box = $('subtext'); if (!el || !box || !el.style || !window.matchMedia || !window.matchMedia('(min-width: 1000px) and (min-height: 600px)').matches) return;
    var len = el.textContent.length; if (!force && Math.abs(len - fitLen) < 12) return; fitLen = len;
    el.style.fontSize = ''; var fs = parseFloat(getComputedStyle(el).fontSize) || 20;
    for (var i = 0; i < 12 && fs > 13 && box.scrollHeight > box.clientHeight + 1; i++) { fs -= 1; el.style.fontSize = fs + 'px'; }
  }
  // sound that could not start (a browser blocked it): say so, and start it on the next tap anywhere
  function soundGate() {
    var st = Sound.state ? Sound.state() : 'running', b = $('mute'); if (!b || !b.classList) return;
    var blocked = G.phase !== 'title' && st === 'suspended';
    if (blocked !== !!G.soundBlocked) { G.soundBlocked = blocked; b.classList.toggle('blocked', blocked); b.textContent = blocked ? 'TAP FOR SOUND' : (Sound.isMuted() ? 'SOUND OFF' : 'SOUND ON'); }
  }
  document.addEventListener('pointerdown', function () { if (G.soundBlocked && Sound.resume) Sound.resume(); }, true);

  // ---------- cinematic cut-ins ----------
  function cue(kind) { G.beatQ.push(kind); }
  function beats() {
    var S = G.S, f = G.bf;
    if (G.phase === 'play' || G.phase === 'dying') {
      if (S.act !== 2) {
        if (!f.nell && S.nell.found && !S.nell.done && S.lamp === 'south' && Math.abs(G.lampX - Scene.SOUTH_X) < 70) { f.nell = 1; cue('nell'); }
        if (!f.wreck && S.nell.wrecked && S.nell.found) { f.wreck = 1; cue('wreck'); }
        if (!f.over && S.hal.mob) { f.over = 1; cue('overboard'); }
        if (!f.reef && S.hal.done === 'aground') { f.reef = 1; cue('reef'); }
      } else if (S.a2 && !f.launch && S.a2.commit != null) { f.launch = 1; cue('launch'); }
    }
    if (!G.beat && G.beatQ.length) {
      G.beat = { kind: G.beatQ.shift(), t0: G.t };
      Sound.motif(G.beat.kind === 'nell' || G.beat.kind === 'launch' ? 'stingGood' : 'stingGrey');
    }
    if (G.beat && !Scene.beat(scene, { kind: G.beat.kind, t: G.t - G.beat.t0, reduce: G.reduce })) G.beat = null;
  }

  // ---------- first watch: four things to learn, one at a time ----------
  var COACH = [
    ['TUNE', 'Slide the dial until the voice comes through clear.'],
    ['SEARCH', 'Other boats are on other frequencies. Slide the dial along (or press SEEK) to find them.'],
    ['ANSWER', 'Pick a reply. Every transmission burns one bar of the generator.'],
    ['AIM', 'The lamp lights one approach at a time. Press NORTH or SOUTH to swing it.']
  ];
  function coach() {
    var el = $('coach'); if (!el) return;
    var c = G.coach, S = G.S;
    if (!c || G.phase !== 'play' || S.act === 2) { if (!el.hidden) el.hidden = true; return; }
    if (!c.done[0] && G.line && G.line.started && signal(G.line.st) > 0.93) c.done[0] = 1;
    if (!c.done[1] && (S.met.ada || S.met.hal || S.met.nell)) c.done[1] = 1;
    if (!c.done[2] && S.tick > 0) c.done[2] = 1;
    if (!c.done[3] && G.lampMoved) c.done[3] = 1;
    var i = c.done.indexOf(0), key = i + ':' + c.done.join('');
    if (i < 0) {
      if (!c.endAt) { c.endAt = G.t + 3.5; el.innerHTML = '<b>\u2713</b> <span>You have the watch. Nobody can tell you who to save.</span>'; el.className = 'ok'; try { localStorage.setItem('marrow.coach', '1'); } catch (e) {} }
      if (G.t > c.endAt) { G.coach = null; el.hidden = true; }
      return;
    }
    if (c.key !== key) {
      c.key = key; el.hidden = false; el.className = '';
      var n = c.done.reduce(function (a, b) { return a + b; }, 0);
      el.innerHTML = '<b>' + (n + 1) + ' / 4 \u00b7 ' + COACH[i][0] + '</b> <span>' + COACH[i][1] + '</span>';
    }
  }

  // ---------- the night so far: who is where, as far as the keeper knows ----------
  function esc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function logLine(who, text, you) { G.heard = G.heard || []; text = String(text || ''); G.heard.push([who, text.length > 78 ? text.slice(0, 76).replace(/\s+\S*$/, '') + '\u2026' : text, you]); if (G.heard.length > 6) G.heard.shift(); }
  function ledger() {
    var el = $('ledger'); if (!el) return; var S = G.S, L = [], a, h, n;
    if (G.phase !== 'play') { if (el.innerHTML) el.innerHTML = ''; return; }
    if (S.act !== 2) {
      if (S.met.ada) { a = S.ada; L.push(["WREN'S LUCK", a.done === 'home' ? 'through the Gap, home' : a.done === 'ferry' ? 'crew aboard the Halcyon' : a.rescue ? 'in the Gap, reaching for the child' : a.route === 'south' ? 'running for the South Gap' : a.route === 'north' ? 'labouring north, pumps failing' : 'sinking, waiting on your word', a.done ? 'ok' : '']); }
      if (S.met.hal) { h = S.hal; L.push(['HALCYON', (h.done === 'home' ? 'in harbour' : h.done === 'aground' ? 'on the north reef' : h.done === 'dawn' ? 'standing off until dawn' : h.mode === 'approach' ? 'coming in on your lamp' : h.mode === 'blind' ? 'coming in with no lamp' : (h.mode === 'holding' || h.mode === 'short') ? 'holding offshore' : 'waiting for the lamp') + (h.mob && h.done !== 'aground' ? ' \u00b7 a man overboard' : ''), h.done === 'aground' || h.mob ? 'bad' : h.done ? 'ok' : '']); }
      if (S.nell.found) { n = S.nell; L.push(['NELL', n.done === 'ada' ? "aboard Wren's Luck" : n.done === 'beach' ? 'ashore on the south beach' : n.done === 'marker' ? 'on the south marker, skiff gone' : 'adrift in the Gap: needs the lamp south', n.done === 'marker' ? 'bad' : n.done ? 'ok' : '']); }
    } else if (S.a2) {
      var A = S.a2, NAME = { raft: "WREN'S RAFT", reef: 'HALCYON', marker: 'NELL', mob: 'MR OKAFOR', petrel: 'PETREL' }, WHERE = { raft: 'three in a raft, south', reef: 'on the north reef', marker: 'on the south marker', mob: 'in the water, drifting south', petrel: 'standing into the reef, north' }, k;
      for (k in A.cases) { var got2 = A.life === 'found' && A.target === k, srch = k === 'mob' && A.adaSearch, gone = !!A.life && !got2;       // once the one run is spent, say plainly who it did not reach
        L.push([NAME[k], got2 ? 'the lifeboat has them' : srch ? "in the water \u00b7 Wren's Luck is searching" : gone ? 'not reached \u00b7 still ' + WHERE[k] : WHERE[k], got2 ? 'ok' : (gone && !srch) ? 'bad' : '']); }
      L.push(['LIFEBOAT', A.life === 'never' ? 'bar shut: cannot launch' : A.life === 'found' ? 'home' : A.life === 'empty' ? 'home, empty' : A.commit != null ? 'out, steering for your flashes' : A.target ? 'waiting for GO' : 'one run, waiting for a name', A.life === 'never' || A.life === 'empty' ? 'bad' : '']);
    }
    var logHtml = '', nCh = ($('choices').children || []).length, H = G.heard || [];
    if (nCh < 2 && H.length) logHtml = '<b>RADIO LOG</b>' + H.slice(-3).map(function (r) { return '<span class="lg' + (r[2] ? ' you' : '') + '"><i>' + esc(r[0]) + '</i> ' + esc(r[1]) + '</span>'; }).join('');
    var html = L.length ? logHtml + '<b>THE NIGHT SO FAR</b>' + L.map(function (r) { return '<span class="' + r[2] + '"><i>' + r[0] + '</i> ' + r[1] + '</span>'; }).join('') : '';
    if (nCh >= 3) html = '';       // three or more replies need the whole column: the lists step aside so no reply is ever covered
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  // ---------- HUD ----------
  function hud() {
    ledger();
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
    else if (S.tick >= Story.NELL_FROM - 1) { tide.textContent = 'OPEN \u00b7 EBB RACING'; tide.className = 'warn'; }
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
    if (SpeechRec && !G.talkTold && cs.length) {
      var told = false; try { told = !!localStorage.getItem('marrow.talk'); } catch (e) {}
      G.talkTold = true;
      if (!told) { if ($('talk').classList) $('talk').classList.add('hint'); toast('You can answer OUT LOUD: hold V (or the blue button) and say one of the replies; its key words are enough. Said fast, or claiming something untrue about the lamp, it is taken that way.', ''); }
    }
    // on short screens the replies can land below the fold: bring them into view
    ledger();
    var lastB = $('choices').lastChild;
    if (lastB && lastB.getBoundingClientRect && lastB.scrollIntoView && lastB.getBoundingClientRect().bottom > window.innerHeight - 4) lastB.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }
  function pick(st, i, text) {
    if (G.phase !== 'play' || G.line) return;
    if (!Story.choose(G.S, st, i)) return;
    Sound.transmit(); G.txT = G.t;
    clearChoices();
    setSub('YOU · MARROW LIGHT', '“' + text + '”', 'you'); logLine('YOU', text, true);
    syncDelays();
    G.readyAt[st] = Math.max(G.readyAt[st] || 0, G.t + 1.0);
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
    if ($('talk').classList) $('talk').classList.remove('hint'); try { localStorage.setItem('marrow.talk', '1'); } catch (e) {}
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
    if (p.tele || (p.say && Sound.hasVoice(p.id))) p.text = p.say || Story.sayOf(p.text);      // teleprinter lines read as sentences, not capitals
    var L = { st: st, id: p.id, text: p.text, t0: G.t, dur: Math.max(2, p.text.length * 0.06), started: false, spk: p.spk || st, who: p.who || null, tele: false };
    L.tele = !!p.tele && !Sound.hasVoice(p.id);     // lines without a voice file come by teleprinter
    L.read = L.tele && !!Sound.hasRead && Sound.hasRead(p.id) === true;       // ...and some of those are read back aloud by the set's operator voice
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
    setSub(lineLabel(L), L.text); if (L.tele) $('line').className = 'tele'; fitLine(true);
    logLine(String(lineLabel(L)).split('\u00b7')[0].trim(), L.text, false);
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
  function startAct2(skipped) {
    var F = Story.finalize(G.S); if (!skipped) remember('marrow.endings', F.key);
    Story.startAct2(G.S);
    G.phase = 'play'; G.line = null; G.lastWord = null; G.txT = null; G.shownIdle = null; G.readyAt = { tob: G.t + 2.2 }; G.lockT = 0;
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
    var found = G.short ? getFound('marrow.endings') : remember('marrow.endings', F.key), logs = two ? remember('marrow.logs', F.log) : getFound('marrow.logs');
    $('loglines').innerHTML = ''; $('endtitle').textContent = F.title; $('endtitle').className = ''; $('endsub').textContent = two ? F.logTitle : ''; $('endsub').className = '';
    $('endcount').textContent = ''; $('endbtns').hidden = true; $('skipend').hidden = false; $('endmap').hidden = true;
    $('credits').textContent = 'Directed by Kaushik Srinivasan. Code written with an AI coding assistant; voices and sound by ElevenLabs (elevenlabs.io). Sea, rain and generator recordings: Joseph Sardin, BigSoundBank.com (CC0). Music: an adaptive score synthesised in the browser, with no recordings. Teleprinter read-back voice: Kokoro, an open-source text-to-speech model (Apache-2.0). Character portraits and scene paintings generated with Google Gemini image generation (AI Studio).';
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
    ['all', 'Everyone you spoke to came home. One man you never spoke to went over a rail.'],
    ['breathing', 'Everyone you spoke to is alive, though not tidily. Count the one in the water.'],
    ['fourth', 'Two ships home, and a voice you never heard.'],
    ['promise', 'You found her. Then the lamp was somewhere else.'],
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
  function begin(short) {
    short = short === true;
    G.reduce = $('reduce').checked;
    Sound.init().then(function () {
      Sound.theme(false); Sound.powerUp(); Sound.ambience(0.5); Sound.weather(1);
      var keep = { reduce: G.reduce, t: G.t, last: G.last };
      var appEl2 = $('app'); if (appEl2.classList) appEl2.classList.remove('ended'); G.txT = null;
      G.S = Story.create(); G.phase = 'play'; G.pos = ST.tob.freq; G.line = null; G.readyAt = { tob: G.t + 0.7 };   // on the shore station from the first second: a voice, not static
      G.heard = []; G.tuneHint = false; G.bf = {}; G.beatQ = []; G.beat = null; G.seekTo = null; G.lampMoved = false;
      var seen = false; try { seen = !!localStorage.getItem('marrow.coach'); } catch (e) {}
      G.coach = seen ? null : { done: [0, 0, 0, 0], key: '', endAt: 0 };
      Scene.preload();
      Sound.motif('open');
      G.lockT = 0; G.power = 1; G.dawn = 0; G.lastWord = null; G.epi = null; G.hintT = 0; G.hinted = false;
      G.reduce = keep.reduce;
      $('toast').innerHTML = ''; clearChoices(); setSub('', 'Static. Then a carrier wave, close by.', 'dim');
      $('title').classList.add('fade'); $('end').classList.add('fade');
      setTimeout(function () { $('title').hidden = true; if (G.phase !== 'end') $('end').hidden = true; }, 1200);
      hud();
      G.short = short;
      if (short) {       // the short watch: the storm is not played. It is settled as if nobody answered the radio, and says so.
        var gd = 0; while (!G.S.over && gd++ < 40) Story.wait(G.S);
        G.S.events = []; G.coach = null; G.beatQ = [];
        startAct2(true);
        if (Scene.snap) Scene.snap(G.S);
        var cz = G.S.a2.cases, was = [];
        if (cz.raft) was.push('the trawler is lost and her crew are in a raft'); if (cz.reef) was.push('the ferry is aground'); if (cz.mob) was.push('a man is overboard from the ferry');
        if (cz.marker) was.push('a child is on the south marker'); if (cz.petrel) was.push('a yacht is standing into the reef');
        toast('SHORT WATCH \u00b7 the storm was skipped, settled as if nobody answered the radio: ' + was.join('; ') + '.', '');
      }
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
          if (ls > 0.3) { $('line').textContent = windowed(G.line.text, n); var wantC = G.line.tele ? 'tele' : ''; if ($('line').className !== wantC) $('line').className = wantC; fitLine(false); }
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

    var sk = fit($('scene'), 960, 400, 1440);   /* capped: a bigger window must not cost frames on a modest machine */ scene.setTransform(sk, 0, 0, sk, 0, 0);
    if (G.seekTo != null && !dragging) {
      var sd = G.seekTo - G.pos, sstep = dt * 34;
      if (Math.abs(sd) <= sstep) { G.pos = G.seekTo; G.seekTo = null; } else G.pos += (sd > 0 ? 1 : -1) * sstep;
    }
    if (G.phase === 'play') {
      var ten = S.act === 2 ? 0.34 + 0.5 * S.tick / Story.MAX2 + (S.a2.commit != null && !S.a2.life ? 0.14 : 0)
        : 0.12 + 0.6 * S.tick / Story.MAX_TX + (S.hal.mob ? 0.1 : 0) + (S.nell.wrecked && S.nell.found ? 0.1 : 0) + (S.hal.done === 'aground' ? 0.18 : 0);
      Sound.score(true, { tension: ten, lamp: S.lamp, act: S.act, speaking: !!(G.line && G.line.started && !G.line.tele), flash: G.flash });
    } else Sound.score(false);
    Scene.draw(scene, { strobe: G.phase === 'play' && S.act === 2, t: G.t, dt: dt, S: S, lampX: G.lampX, flash: G.flash, reduceFlash: G.reduce, power: G.power, dawn: G.dawn, noFrame: G.noFrame, fuel: G.phase === 'play' ? 1 - S.tick / maxTx() : 1, noLabels: ($('scene').clientWidth || 960) < 620, tx: G.txT == null ? null : G.t - G.txT });
    beats(); coach(); soundGate();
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
    var cvd = $('dial'), zoom = cvd.clientWidth > 0 && cvd.clientWidth < 620;
    G.zoom = zoom;
    var g = dial, W = 960, H = zoom ? 236 : 84, F = zoom ? 2.5 : 1, sy = H / 84, U = zoom ? 24 : 9, x, i, lit = G.phase === 'dying' || G.phase === 'end' ? Math.max(0.15, G.power) : 1;
    if (cvd.height !== H) cvd.height = H;
    function X(u) { return zoom ? 480 + (u - G.pos) * U : 30 + u * 9; }
    var bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, shade('#3b2a10', lit)); bg.addColorStop(0.5, shade('#6a4a17', lit)); bg.addColorStop(1, shade('#2a1d0b', lit));
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    for (i = 0; i <= 100; i++) {
      x = X(i); if (x < -30 || x > W + 30) continue;
      var major = i % 10 === 0, mid = i % 5 === 0;
      g.fillStyle = 'rgba(255,231,181,' + (major ? 0.9 : mid ? 0.6 : 0.3) * lit + ')';
      g.fillRect(x - 0.5 * F, 44 * sy, 1.5 * F, (major ? 22 : mid ? 15 : 9) * sy);
      if (major || (zoom && mid)) { g.font = '600 ' + Math.round((major ? 12 : 10) * F) + 'px ui-monospace, Consolas, monospace'; g.fillText(String(2000 + i * 4), x, 80 * sy); }
    }
    g.font = '600 ' + Math.round(10 * F * (zoom ? 0.8 : 1)) + 'px ui-monospace, Consolas, monospace'; g.fillStyle = 'rgba(255,231,181,' + 0.45 * lit + ')';
    g.textAlign = 'left'; g.fillText(zoom ? 'kHz' : 'kHz  ·  MARINE BAND', zoom ? 16 : 30, 14 * sy); g.textAlign = 'center';
    // pencilled labels for stations already heard (off the edge of a zoomed dial: an arrow that says which way they are)
    var offL = 0, offR = 0;
    keys().forEach(function (k) {
      if (!G.S.met[k]) return;
      var sx = X(ST[k].freq), w = (ST[k].label.length * 7.4 + 12) * F;
      if (zoom && (sx < w / 2 + 6 || sx > W - w / 2 - 70)) {
        var left = sx < 480, row = left ? offL++ : offR++;
        g.font = 'italic 600 ' + Math.round(10 * F) + 'px Georgia, serif'; g.textAlign = left ? 'left' : 'right';
        g.fillStyle = 'rgba(240,232,214,' + 0.8 * lit + ')'; g.fillText(left ? '\u25c0 ' + ST[k].label : ST[k].label + ' \u25b6', left ? 70 : W - 76, (26 + row * 12) * sy);
        g.textAlign = 'center'; return;
      }
      g.save(); g.translate(sx, 30 * sy); g.rotate(-0.06);
      g.fillStyle = 'rgba(240,232,214,' + 0.92 * lit + ')'; g.fillRect(-w / 2, -13 * F, w, 16 * F);
      g.fillStyle = '#2a2a33'; g.font = 'italic 600 ' + Math.round(11 * F) + 'px Georgia, serif'; g.fillText(ST[k].label, 0, -1 * F); g.restore();
    });
    // needle
    x = X(G.pos);
    // tuning eye: a green fan that closes as the signal locks, like the valve sets had
    var eyeS = G.line ? signal(G.line.st) : b.s, er = zoom ? 26 : 13, ex = W - er - 17, ey = er + 7, open = (1 - eyeS) * 1.35 + 0.05;
    g.fillStyle = '#04120b'; g.beginPath(); g.arc(ex, ey, er, 0, 6.3); g.fill();
    g.fillStyle = 'rgba(125,255,184,' + (0.55 + 0.4 * eyeS) * lit + ')'; g.beginPath(); g.moveTo(ex, ey); g.arc(ex, ey, er - 1, Math.PI / 2 + open, Math.PI / 2 - open + 6.283); g.closePath(); g.fill();
    g.fillStyle = '#04120b'; g.beginPath(); g.arc(ex, ey, er * 0.25, 0, 6.3); g.fill();
    g.strokeStyle = 'rgba(232,190,120,' + 0.6 * lit + ')'; g.lineWidth = 1; g.beginPath(); g.arc(ex, ey, er + 0.5, 0, 6.3); g.stroke();
    // the band lights up for a moment when you transmit
    var txp = G.txT != null ? Math.max(0, 1 - (G.t - G.txT) / 1.2) : 0;
    if (txp > 0) { g.fillStyle = 'rgba(255,120,90,' + 0.22 * txp + ')'; g.fillRect(0, 0, W, H); }
    var gr = 60 * F, glow = g.createRadialGradient(x, 50 * sy, 2, x, 50 * sy, gr); glow.addColorStop(0, 'rgba(255,90,60,' + (0.22 + 0.4 * b.s) * lit + ')'); glow.addColorStop(1, 'rgba(255,90,60,0)');
    g.fillStyle = glow; g.fillRect(x - gr, 0, gr * 2, H);
    g.fillStyle = shade('#ff5a3c', Math.max(0.4, lit)); g.fillRect(x - 1.5 * F, 40 * sy, 3 * F, H - 44 * sy);
    g.beginPath(); g.moveTo(x - 7 * F, 36 * sy); g.lineTo(x + 7 * F, 36 * sy); g.lineTo(x, 46 * sy); g.fill();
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
  var dragX0 = 0, dragP0 = 0;
  function slide(e) { var r = $('dial').getBoundingClientRect(); setPos(dragP0 - (e.clientX - dragX0) / r.width * 40); }       // 40 units of band are on screen when zoomed
  function nearest() {       // the station whose carrier the needle is already inside, if any
    var best = null, bs = 0.2; keys().forEach(function (k) { var sg = signal(k); if (sg > bs) { bs = sg; best = k; } }); return best;
  }
  $('band').addEventListener('pointerdown', function (e) {
    dragging = true; G.seekTo = null; try { $('band').setPointerCapture(e.pointerId); } catch (err) {}
    if (G.zoom) { dragX0 = e.clientX; dragP0 = G.pos; } else setPos(dialX(e));
  });
  $('band').addEventListener('pointermove', function (e) { if (dragging) { if (G.zoom) slide(e); else setPos(dialX(e)); } });
  function dragEnd() {
    if (dragging && G.zoom) { var k = nearest(); if (k) G.seekTo = ST[k].freq; }       // a thumb is not a fine-tuning knob: settle onto the carrier it found
    dragging = false;
  }
  $('band').addEventListener('pointerup', dragEnd);
  $('band').addEventListener('pointercancel', dragEnd);
  /* Seek: glide to the next strong carrier in that direction, or to the end of the band if there is none.
     A weak set (the bottom of the dial) is passed over until somebody has told you it is there. */
  function seekable(k) {
    var S = G.S;
    if (k !== 'nell') return true;
    return S.act === 2 ? !!(S.a2 && (S.a2.cases.marker || S.a2.cases.petrel)) : (S.knows.nell || S.met.nell);
  }
  function seek(dir) {
    if (G.phase !== 'play') return;
    var from = G.seekTo != null ? G.seekTo : G.pos, best = null;
    keys().forEach(function (k) {
      if (!seekable(k)) return; var fq = ST[k].freq;
      if ((fq - from) * dir > 0.4 && (best == null || (fq - best) * dir < 0)) best = fq;
    });
    G.seekTo = best == null ? (dir > 0 ? 100 : 0) : best; Sound.click(dir > 0 ? 520 : 440);
  }
  function hold(id, fn) {
    var el = $(id), tm = null; if (!el) return;
    function stop() { if (tm) { clearInterval(tm); tm = null; } }
    el.addEventListener('pointerdown', function (e) { e.preventDefault(); fn(); stop(); tm = setInterval(fn, 110); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { el.addEventListener(n, stop); });
  }
  if ($('seekL')) { $('seekL').onclick = function () { seek(-1); }; $('seekR').onclick = function () { seek(1); }; }
  hold('nudgeL', function () { if (G.phase === 'play') { G.seekTo = null; setPos(G.pos - 0.3); } });
  hold('nudgeR', function () { if (G.phase === 'play') { G.seekTo = null; setPos(G.pos + 0.3); } });
  // caption size: three steps, remembered
  var capN = 0; try { capN = +localStorage.getItem('marrow.cap') || 0; } catch (e) {}
  function capApply() { var ap = $('app'); if (ap && ap.classList) { ap.classList.remove('cap1'); ap.classList.remove('cap2'); if (capN) ap.classList.add('cap' + capN); } if ($('capsize')) $('capsize').textContent = ['TEXT SIZE: S', 'TEXT SIZE: M', 'TEXT SIZE: L'][capN]; }
  if ($('capsize')) $('capsize').onclick = function () { capN = (capN + 1) % 3; try { localStorage.setItem('marrow.cap', String(capN)); } catch (e) {} capApply(); };
  capApply();
  $('scene').addEventListener('pointerdown', function () { if (G.beat && G.t - G.beat.t0 > 0.6) G.beat.t0 = G.t - Scene.BEAT_LEN + 0.5; });       // a tap lets a cut-in go
  $('band').addEventListener('wheel', function (e) { e.preventDefault(); setPos(G.pos + (e.deltaY > 0 ? 0.5 : -0.5)); }, { passive: false });

  function setLamp(side) {
    if (G.phase !== 'play' || G.S.lamp === side) return;
    G.S.lamp = side; G.lampMoved = true; Sound.lever(); Sound.lampCue(side); G.shownKey = ''; hud();
  }
  $('lampN').onclick = function () { setLamp('north'); };
  $('lampS').onclick = function () { setLamp('south'); };
  $('wait').onclick = passTime;
  $('talk').addEventListener('pointerdown', function (e) { e.preventDefault(); talkStart(); });
  $('talk').addEventListener('pointerup', talkStop); $('talk').addEventListener('pointerleave', talkStop);
  document.addEventListener('keyup', function (e) { if (e.key === 'v' || e.key === 'V') talkStop(); });
  $('standdown').onclick = function () { beginEnd(true); };
  $('sub').onclick = function () { if (G.phase === 'play') skipLine(); };
  $('begin').onclick = function () { begin(false); };
  if ($('short')) $('short').onclick = function () { begin(true); };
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
    if (e.key === 'ArrowLeft') { G.seekTo = null; setPos(G.pos - step); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { G.seekTo = null; setPos(G.pos + step); e.preventDefault(); }
    else if (e.key === 'PageDown' || e.key === ']') { seek(1); e.preventDefault(); }
    else if (e.key === 'PageUp' || e.key === '[') { seek(-1); e.preventDefault(); }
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
