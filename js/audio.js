/* MARROW LIGHT - audio. Voice files (audio/vo/<id>.mp3) are used when listed in
   audio/manifest.json; otherwise every line falls back to a synthesised radio "voice"
   so the game is fully playable with no assets at all. Storm, static and music are
   synthesised with WebAudio, and can be overridden by manifest sfx entries. */
(function (root) {
  'use strict';
  var ctx = null, master, lowpass, voiceBus, voiceGain, staticGain, whistle, whistleGain, ambGain, musicGain;
  var manifest = { vo: [], sfx: [] }, buffers = {}, loading = {};
  var current = null, muted = false, themeNodes = null, outNode = null;
  var BASE = { tob: 104, ada: 196, hal: 82, nell: 330 };

  function noiseBuffer(seconds, brown) {
    var n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  }
  function loop(buffer, dest) {
    var s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(dest); s.start(); return s;
  }
  function shaper(amount) {
    var n = 256, c = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i * 2 / n - 1; c[i] = Math.tanh(x * amount) / Math.tanh(amount); }
    var w = ctx.createWaveShaper(); w.curve = c; return w;
  }

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return Promise.resolve(); }
    var AC = root.AudioContext || root.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9;
    lowpass = ctx.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 16000;
    var comp = ctx.createDynamicsCompressor();
    master.connect(lowpass); lowpass.connect(comp); comp.connect(ctx.destination); outNode = comp;

    // radio voice chain
    voiceBus = ctx.createGain();
    var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2900;
    var sh = shaper(2.2);
    voiceGain = ctx.createGain(); voiceGain.gain.value = 0;
    voiceBus.connect(hp); hp.connect(lp); lp.connect(sh); sh.connect(voiceGain); voiceGain.connect(master);

    // static + tuning whistle
    staticGain = ctx.createGain(); staticGain.gain.value = 0;
    var sbp = ctx.createBiquadFilter(); sbp.type = 'bandpass'; sbp.frequency.value = 1700; sbp.Q.value = 0.5;
    loop(noiseBuffer(2, false), sbp); sbp.connect(staticGain); staticGain.connect(master);
    whistle = ctx.createOscillator(); whistle.type = 'sine'; whistle.frequency.value = 900;
    whistleGain = ctx.createGain(); whistleGain.gain.value = 0;
    whistle.connect(whistleGain); whistleGain.connect(master); whistle.start();

    // storm bed (we are indoors: muffled)
    ambGain = ctx.createGain(); ambGain.gain.value = 0;
    ambGain.connect(master);
    startStorm();

    musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(master);

    return fetch('audio/manifest.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (m) { if (m) { manifest.vo = m.vo || []; manifest.sfx = m.sfx || []; } preload(); useSfxOverrides(); })
      .catch(function () {});
  }

  var stormSynth = [];
  function startStorm() {
    var wind = ctx.createBiquadFilter(); wind.type = 'lowpass'; wind.frequency.value = 420;
    var windG = ctx.createGain(); windG.gain.value = 0.55;
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; var lfoG = ctx.createGain(); lfoG.gain.value = 0.25;
    lfo.connect(lfoG); lfoG.connect(windG.gain); lfo.start();
    var a = loop(noiseBuffer(4, true), wind); wind.connect(windG); windG.connect(ambGain);
    var rain = ctx.createBiquadFilter(); rain.type = 'highpass'; rain.frequency.value = 3800;
    var rainG = ctx.createGain(); rainG.gain.value = 0.035;
    var b = loop(noiseBuffer(3, false), rain); rain.connect(rainG); rainG.connect(ambGain);
    stormSynth = [windG, rainG, a, b];
  }
  function useSfxOverrides() {
    if (manifest.sfx.indexOf('storm') >= 0) {
      load('sfx/storm').then(function (buf) {
        if (!buf) return;
        stormSynth[0].gain.value = 0.12; stormSynth[1].gain.value = 0.01;
        var g = ctx.createGain(); g.gain.value = 0.6; loop(buf, g); g.connect(ambGain);
      });
    }
    ['horn', 'theme'].forEach(function (k) { if (manifest.sfx.indexOf(k) >= 0) load('sfx/' + k); });
  }

  function load(key) {
    if (buffers[key]) return Promise.resolve(buffers[key]);
    if (loading[key]) return loading[key];
    loading[key] = fetch('audio/' + key + '.mp3').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then(function (ab) { return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); }); })
      .then(function (buf) { buffers[key] = buf; return buf; })
      .catch(function () { return null; });
    return loading[key];
  }
  function preload() {
    var ids = manifest.vo.slice(), i = 0;
    (function next() { if (i >= ids.length) return; load('vo/' + ids[i++]).then(next); })();
  }

  /* Synthesised stand-in voice: one oscillator, pitch and envelope driven by the text. */
  function blipVoice(text, st) {
    var t0 = ctx.currentTime + 0.05, t = t0, base = BASE[st] || 150;
    var osc = ctx.createOscillator(); osc.type = 'sawtooth';
    var form = ctx.createBiquadFilter(); form.type = 'bandpass'; form.frequency.value = base * 5; form.Q.value = 1.2;
    var g = ctx.createGain(); g.gain.value = 0;
    osc.connect(form); form.connect(g); g.connect(voiceBus);
    for (var i = 0; i < text.length; i++) {
      var ch = text.charCodeAt(i), c = text[i];
      if (c === ' ') { g.gain.setValueAtTime(0, t); t += 0.035; continue; }
      if (c === ',' ) { g.gain.setValueAtTime(0, t); t += 0.16; continue; }
      if (c === '.' || c === '?' || c === '!') { g.gain.setValueAtTime(0, t); t += 0.3; continue; }
      if (i % 2) continue; // one "syllable" per two letters
      var f = base * (1 + (((ch * 7) % 9) - 4) * 0.045);
      osc.frequency.setValueAtTime(f, t);
      form.frequency.setValueAtTime(base * (3 + (ch % 5)), t);
      g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.02); g.gain.linearRampToValueAtTime(0.12, t + 0.085);
      t += 0.095;
    }
    g.gain.setValueAtTime(0, t);
    osc.start(t0); osc.stop(t + 0.05);
    return { node: osc, duration: t - t0 + 0.1 };
  }

  /* Speak a line. opts.onStart(duration) fires when audio begins, opts.onEnd() when it completes. */
  function speak(id, text, st, opts) {
    stop();
    var h = { id: id, cancelled: false, src: null, timer: null };
    current = h;
    function begin(buf) {
      if (h.cancelled) return;
      var dur;
      if (buf) {
        var s = ctx.createBufferSource(); s.buffer = buf; s.connect(voiceBus); s.start(ctx.currentTime + 0.05);
        h.src = s; dur = buf.duration + 0.1;
      } else {
        var b = blipVoice(text, st); h.src = b.node; dur = b.duration;
      }
      h.start = ctx.currentTime; h.duration = dur;
      if (opts.onStart) opts.onStart(dur);
      h.timer = setTimeout(function () { if (!h.cancelled) { current = null; if (opts.onEnd) opts.onEnd(); } }, dur * 1000);
    }
    if (manifest.vo.indexOf(id) >= 0) load('vo/' + id).then(begin); else begin(null);
    return h;
  }
  function stop() {
    if (!current) return;
    current.cancelled = true; clearTimeout(current.timer);
    try { if (current.src) current.src.stop(); } catch (e) {}
    current = null;
  }
  /* Jump to the end of the current line (player skipped). */
  function finish(cb) { stop(); if (cb) cb(); }

  function setTuning(signal, staticLevel, whistleHz) {
    if (!ctx) return;
    var t = ctx.currentTime;
    voiceGain.gain.setTargetAtTime(signal * 1.0, t, 0.05);
    staticGain.gain.setTargetAtTime(staticLevel * 0.16, t, 0.05);
    var wg = (signal > 0.04 && signal < 0.8) ? 0.02 * Math.sin(signal * Math.PI) : 0;
    whistleGain.gain.setTargetAtTime(wg, t, 0.05);
    whistle.frequency.setTargetAtTime(whistleHz, t, 0.03);
  }
  function ambience(level) { if (ctx) ambGain.gain.setTargetAtTime(level, ctx.currentTime, 0.8); }

  function env(node, peak, a, d) {
    var t = ctx.currentTime; node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a); node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function click(freq) {
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = freq || 1400;
    o.connect(g); g.connect(master); env(g, 0.05, 0.002, 0.04); o.start(); o.stop(ctx.currentTime + 0.08);
  }
  function lever() {
    if (!ctx) return;
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer(0.25, true); f.type = 'lowpass'; f.frequency.value = 900;
    s.connect(f); f.connect(g); g.connect(master); env(g, 0.7, 0.005, 0.22); s.start();
    var o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(140, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.2); o.connect(og); og.connect(master);
    env(og, 0.3, 0.005, 0.25); o.start(); o.stop(ctx.currentTime + 0.3);
  }
  function transmit() {
    if (!ctx) return;
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer(0.3, false); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 2;
    s.connect(f); f.connect(g); g.connect(master); env(g, 0.14, 0.004, 0.2); s.start();
    setTimeout(function () { click(880); }, 180);
  }
  function thunder(strength) {
    if (!ctx) return;
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer(3.5, true); f.type = 'lowpass'; f.frequency.value = 180 + 300 * strength;
    s.connect(f); f.connect(g); g.connect(master);
    var t = ctx.currentTime; g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9 * strength + 0.2, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    s.start();
  }
  function horn() {
    if (!ctx) return;
    if (buffers['sfx/horn']) { var s = ctx.createBufferSource(), sg = ctx.createGain(); sg.gain.value = 0.2; s.buffer = buffers['sfx/horn']; s.connect(sg); sg.connect(master); s.start(); return; }
    [98, 147.5].forEach(function (fq) {
      var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = fq; f.type = 'lowpass'; f.frequency.value = 500;
      o.connect(f); f.connect(g); g.connect(master);
      var t = ctx.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.3);
      g.gain.setValueAtTime(0.12, t + 2.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      o.frequency.setValueAtTime(fq, t + 1.6); o.frequency.linearRampToValueAtTime(fq * 0.94, t + 2.8);
      o.start(); o.stop(t + 3);
    });
  }
  function chime(good) {
    if (!ctx) return;
    (good ? [523, 659, 784] : [311, 233]).forEach(function (fq, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = fq;
      o.connect(g); g.connect(master);
      var t = ctx.currentTime + i * 0.16; g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.start(t); o.stop(t + 1);
    });
  }
  function powerDown() {
    if (!ctx) return;
    var t = ctx.currentTime;
    lowpass.frequency.setValueAtTime(lowpass.frequency.value, t);
    lowpass.frequency.exponentialRampToValueAtTime(260, t + 2.6);
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(18, t + 2.6);
    o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    o.start(); o.stop(t + 2.7);
  }
  function powerUp() { if (ctx) lowpass.frequency.setTargetAtTime(16000, ctx.currentTime, 0.6); }

  /* Slow pad for the title and the morning after. */
  function theme(on, major) {
    if (!ctx) return;
    var t = ctx.currentTime;
    if (!on) { musicGain.gain.setTargetAtTime(0, t, 1.2); return; }
    if (themeNodes) { themeNodes.forEach(function (n) { try { n.stop(t + 3); } catch (e) {} }); themeNodes = null; }
    if (buffers['sfx/theme']) {
      var s = ctx.createBufferSource(); s.buffer = buffers['sfx/theme']; s.loop = true; s.connect(musicGain); s.start();
      themeNodes = [s]; musicGain.gain.setTargetAtTime(0.5, t, 2); return;
    }
    var notes = major ? [110, 164.81, 220, 277.18, 329.63, 493.88] : [110, 164.81, 220, 261.63, 329.63, 392];
    themeNodes = [];
    notes.forEach(function (fq, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = fq; o.detune.value = (i - 2.5) * 3;
      l.frequency.value = 0.07 + i * 0.031; lg.gain.value = 0.035; g.gain.value = 0.045;
      l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(musicGain); o.start(); l.start();
      themeNodes.push(o, l);
    });
    musicGain.gain.setTargetAtTime(0.55, t, 2.5);
  }

  function setMuted(m) { muted = m; if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05); }

  root.Sound = {
    init: init, speak: speak, stop: stop, finish: finish, setTuning: setTuning, ambience: ambience,
    click: click, lever: lever, transmit: transmit, thunder: thunder, horn: horn, chime: chime,
    powerDown: powerDown, powerUp: powerUp, theme: theme, setMuted: setMuted,
    isMuted: function () { return muted; },
    hasVoices: function () { return manifest.vo.length > 0; },
    speaking: function () { return !!current; },
    /* A MediaStream of the final mix, for capturing gameplay audio. */
    tap: function () { var d = ctx.createMediaStreamDestination(); outNode.connect(d); return d.stream; }
  };
})(window);
