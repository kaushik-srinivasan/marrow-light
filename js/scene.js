/* MARROW LIGHT - the view from the lantern room.
   Every picture element is illustrated in code (no image files), in a 960x400 logical space
   that is rendered at whatever pixel size the canvas has, so it stays sharp up to 4K. */
(function (root) {
  'use strict';
  var W = 960, H = 400, HOR = 168;
  var NORTH_X = 215, SOUTH_X = 742;
  var TAU = Math.PI * 2;
  var i;

  function rng(seed) { var s = seed; return function () { s = (s * 16807 + 12345) % 2147483647; return (s & 0xffffff) / 0x1000000; }; }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function mix(a, b, k) {
    k = clamp(k);
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    var r = (pa >> 16) + ((pb >> 16) - (pa >> 16)) * k, gr = ((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * k, bl = (pa & 255) + ((pb & 255) - (pa & 255)) * k;
    return '#' + (0x1000000 + ((r | 0) << 16) + ((gr | 0) << 8) + (bl | 0)).toString(16).slice(1);
  }
  function rgba(hex, a) { var p = parseInt(hex.slice(1), 16); return 'rgba(' + (p >> 16) + ',' + ((p >> 8) & 255) + ',' + (p & 255) + ',' + a + ')'; }

  // ---------- static scenery, generated once ----------
  var R = rng(77);
  var rain = [], stars = [], clouds = [[], [], []], drops = [], gulls = [];
  for (i = 0; i < 230; i++) rain.push({ x: Math.random() * (W + 160), y: Math.random() * H, l: 9 + Math.random() * 18, v: 560 + Math.random() * 420, z: Math.random() });
  for (i = 0; i < 90; i++) stars.push({ x: R() * W, y: R() * HOR * 0.8, a: 0.3 + R() * 0.7, r: 0.5 + R() * 0.9 });
  for (var L = 0; L < 3; L++) for (i = 0; i < 26; i++) clouds[L].push({ x: R() * W * 2, y: 8 + R() * (70 + L * 34), rx: 70 + R() * 150, ry: 10 + R() * (16 + L * 8), a: 0.10 + R() * 0.22 });
  for (i = 0; i < 16; i++) drops.push({ x: R() * W, y: R() * H, v: 6 + R() * 22, l: 5 + R() * 14, p: R() * 10 });
  for (i = 0; i < 5; i++) gulls.push({ x: 300 + R() * 500, y: 40 + R() * 80, s: 0.6 + R() * 0.7, p: R() * 6, v: 6 + R() * 8 });

  // rock clusters as lists of peaks: [x, y] alternating valley/peak, base at y=236
  function cluster(x0, x1, seed, tall) {
    var r = rng(seed), pts = [], x = x0;
    pts.push([x0 - 12, 237]);
    while (x < x1) {
      var k = Math.sin((x - x0) / (x1 - x0) * Math.PI);
      pts.push([x, 233 - (16 + r() * tall) * (0.45 + 0.55 * k)]);       // peak
      x += 8 + r() * 15; pts.push([x, 228 - r() * 9]);                   // notch
      x += 5 + r() * 9;
    }
    pts.push([x1 + 14, 238]);
    return pts;
  }
  var rocks = [cluster(606, 712, 7, 52), cluster(772, 918, 31, 62)];
  var reef = cluster(36, 132, 19, 26);
  var headland = (function () { var r = rng(5), p = [[0, HOR + 3], [0, HOR - 30]]; for (var x = 12; x < 170; x += 14) p.push([x, HOR - 30 + (x / 170) * 26 - r() * 7 * (1 - x / 170)]); p.push([172, HOR + 3]); return p; })();
  var village = (function () { var r = rng(9), v = []; for (var j = 0; j < 9; j++) v.push({ x: 8 + r() * 86, y: HOR - 9 - r() * 14, p: r() * 6 }); return v; })();

  // ---------- vessels ----------
  var ships = {};
  function ship(k, x, y, s) { ships[k] = { x: x, y: y, s: s, a: 0, tx: x, ty: y, ts: s, ta: 1, tilt: 0, ttilt: 0 }; }
  ship('hal', 240, HOR + 8, 0.68); ship('ada', 548, HOR + 14, 0.75); ship('nell', SOUTH_X, 229, 1);

  function targets(S) {
    var h = ships.hal, a = ships.ada, n = ships.nell, f = S.final;
    var hd = S.hal.done || (f && f.hal);
    h.ttilt = 0; h.ta = 1;
    if (hd === 'home') { h.tx = 420; h.ty = 430; h.ts = 2.6; h.ta = 0; }
    else if (hd === 'aground') { h.tx = 96; h.ty = 216; h.ts = 0.95; h.ttilt = -0.2; }
    else if (hd === 'dawn') { h.tx = 262; h.ty = HOR + 6; h.ts = 0.5; }
    else if (S.hal.mode === 'approach' || S.hal.mode === 'blind') {
      var p = clamp(1 - (S.hal.arrive - S.tick) / 2);
      h.tx = 240 - 52 * p; h.ty = HOR + 14 + 60 * p; h.ts = 0.75 + 0.45 * p;
    } else { h.tx = 240; h.ty = HOR + 8; h.ts = 0.68; }
    var ad = S.ada.done || (f && f.ada);
    a.ta = 1; a.ttilt = 0;
    if (ad === 'home') { a.tx = 600; a.ty = 430; a.ts = 2.2; a.ta = 0; }
    else if (ad === 'ferry' || ad === 'lost') { a.ta = 0; a.ttilt = 0.5; a.ty = a.y + 0.2; }
    else if (S.ada.route === 'south') {
      var atGap = S.tick >= S.readyTick.ada;
      a.tx = atGap ? SOUTH_X + 10 : 584; a.ty = atGap ? 252 : 254; a.ts = atGap ? 1.0 : 0.95;
      if (S.ada.rescue) { a.tx = SOUTH_X + 2; a.ty = 256; a.ts = 1.05; }
    } else if (S.ada.route === 'north') { a.tx = 430; a.ty = HOR + 16; a.ts = 0.8; a.ttilt = 0.07; }
    else { a.tx = 548; a.ty = HOR + 14; a.ts = 0.75; }
    var nd = S.nell.done || (f && f.nell) || (S.nell.wrecked ? 'marker' : null);
    n.ta = nd ? 0 : (S.nell.found ? 1 : 0.35);
    if (nd === 'beach' || nd === 'drift') { n.tx = 700; n.ty = 380; }
  }
  function ease(o, dt) {
    var k = 1 - Math.exp(-dt * 0.55);
    o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; o.s += (o.ts - o.s) * k;
    o.a += (o.ta - o.a) * (1 - Math.exp(-dt * 0.9)); o.tilt += (o.ttilt - o.tilt) * k;
  }

  function glitter(g, x, y, col, t, n, a) {       // a light's reflection on broken water
    for (var j = 0; j < n; j++) {
      var yy = y + 3 + j * 3.2, w = 2.5 + j * 1.3 + Math.sin(t * 3.1 + j * 1.9 + x) * 2;
      g.fillStyle = rgba(col, a * (1 - j / n) * (0.55 + 0.45 * Math.sin(t * 5.3 + j * 2.4 + x * 0.3)));
      g.fillRect(x - w / 2 + Math.sin(t * 2 + j) * 1.5, yy, w, 1.1);
    }
  }

  /* Painted sprites: keyed PNGs from the same gouache set as the portraits. Each is prepared once into a night version
     and a lamplit version, so drawing costs two image blits and no per-frame filtering. Missing image -> the old drawing. */
  var BOX = {};       // where each vessel was last drawn: { x0, y0, x1, y1 (waterline), a }
  var SPR = {};
  function sprite(name, dark) {
    if (SPR[name] === undefined) {
      SPR[name] = null;
      if (typeof Image !== 'undefined' && typeof document !== 'undefined') {
        var im = new Image();
        im.onload = function () {
          try {
            var mk = function (fill) { var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = fill; x.fillRect(0, 0, c.width, c.height); return c; };
            SPR[name] = { w: im.width, h: im.height, night: mk('rgba(4,9,16,' + dark + ')'), lit: mk('rgba(255,226,170,0.08)') };
          } catch (e) { SPR[name] = false; }
        };
        im.onerror = function () { SPR[name] = false; };
        im.src = 'art/' + name + '.png';
      }
    }
    return SPR[name];
  }
  function drawSprite(g, sp, x, y, w, h, lit, flip) {
    g.save();
    if (flip) { g.translate(x + w, y); g.scale(-1, 1); x = 0; y = 0; }
    g.drawImage(sp.night, x, y, w, h);
    if (lit > 0.02) { g.globalAlpha = g.globalAlpha * clamp(lit); g.drawImage(sp.lit, x, y, w, h); }
    g.restore();
  }
  function drawHalcyon(g, o, t, lit, dawn) {
    if (o.a < 0.01) return;
    g.save();
    g.translate(o.x + Math.sin(t * 0.45) * 3.4, o.y + Math.sin(t * 1.1 + 1) * 6.6 * o.s);
    g.rotate(o.tilt + Math.sin(t * 0.8) * 0.08 + Math.sin(t * 1.7 + 1) * 0.022); g.scale(o.s, o.s); g.globalAlpha = o.a;
    var spf = sprite('s_ferry', 0.34);
    if (spf) {       // the painted ferry: wake in code, hull and lights from the painting
      g.fillStyle = 'rgba(210,228,236,' + (0.25 + 0.35 * lit) + ')';
      g.beginPath(); g.ellipse(-70, 12, 16, 2.2, 0, 0, TAU); g.ellipse(66, 12, 9 + Math.sin(t * 4) * 2, 2.6, 0, 0, TAU); g.fill();
      var fw = 204, fh = fw * spf.h / spf.w; drawSprite(g, spf, -fw / 2, 14 - fh, fw, fh, clamp(lit * 0.9 + dawn * 0.7), false);
      BOX.ferry = { x0: o.x - fw / 2 * o.s, x1: o.x + fw / 2 * o.s, y0: o.y + (14 - fh) * o.s, y1: o.y + 14 * o.s, a: o.a, tilt: o.tilt };
      g.restore(); return;
    }
    var hull = mix('#0b1218', '#39424d', lit), top = mix('#1a232b', '#c9c4b4', lit * 0.9 + dawn * 0.4);
    // wake + bow wave
    g.fillStyle = 'rgba(210,228,236,' + (0.25 + 0.35 * lit) + ')';
    g.beginPath(); g.ellipse(-66, 12, 16, 2.2, 0, 0, TAU); g.ellipse(62, 12, 9 + Math.sin(t * 4) * 2, 2.6, 0, 0, TAU); g.fill();
    // hull with sheer
    g.fillStyle = hull;
    g.beginPath(); g.moveTo(-62, -2); g.quadraticCurveTo(0, 2, 66, -6); g.lineTo(56, 12); g.lineTo(-54, 12); g.closePath(); g.fill();
    g.fillStyle = mix('#3a1512', '#7c2f25', lit); g.fillRect(-54, 9, 110, 3);                     // boot topping
    // superstructure
    g.fillStyle = top; g.fillRect(-44, -17, 84, 15); g.fillRect(-30, -28, 52, 11); g.fillRect(-16, -35, 22, 7);
    g.fillStyle = mix('#0b1218', '#20262c', lit); g.fillRect(-44, -4, 84, 2);
    // funnel + smoke
    g.fillStyle = mix('#3a1512', '#a23c2c', lit * 0.8 + dawn * 0.3); g.fillRect(18, -44, 12, 16);
    g.fillStyle = '#05080b'; g.fillRect(18, -46, 12, 3);
    for (var s = 0; s < 5; s++) { var sp = ((t * 0.35 + s * 0.2) % 1); g.fillStyle = 'rgba(120,130,140,' + (0.22 * (1 - sp)) + ')'; g.beginPath(); g.arc(24 - sp * 46, -50 - sp * 16, 4 + sp * 9, 0, TAU); g.fill(); }
    // windows: two decks
    for (var j = 0; j < 10; j++) { g.fillStyle = 'rgba(255,214,130,' + (0.72 + 0.28 * Math.sin(t * 2.3 + j * 1.7)) + ')'; g.fillRect(-40 + j * 8.2, -13, 4.6, 4.4); }
    for (j = 0; j < 6; j++) { g.fillStyle = 'rgba(255,224,160,0.85)'; g.fillRect(-26 + j * 8.2, -25, 4.4, 3.6); }
    // masts, lights
    g.fillStyle = hull; g.fillRect(-2, -52, 1.6, 18); g.fillRect(-48, -30, 1.4, 14);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-1.2, -53, 1.7, 0, TAU); g.fill();
    g.fillStyle = '#ff5a4a'; g.beginPath(); g.arc(62, -7, 1.7, 0, TAU); g.fill();
    g.fillStyle = '#7dffb8'; g.beginPath(); g.arc(-58, -4, 1.5, 0, TAU); g.fill();
    g.restore();
    if (o.a > 0.3 && o.tilt > -0.1) { glitter(g, o.x - 8 * o.s, o.y + 12 * o.s, '#ffd682', t, 7, 0.5 * o.a); glitter(g, o.x + 20 * o.s, o.y + 12 * o.s, '#ffd682', t + 2, 5, 0.35 * o.a); }
  }

  function drawTrawler(g, o, t, lit, dawn) {
    if (o.a < 0.01) return;
    g.save();
    g.translate(o.x + Math.sin(t * 0.6 + 2) * 3.6, o.y + Math.sin(t * 1.5 + 4) * 7.6 * o.s);
    g.rotate(o.tilt + Math.sin(t * 1.1 + 2) * 0.15 + Math.sin(t * 2.3) * 0.035); g.scale(o.s, o.s); g.globalAlpha = o.a;
    var spt = sprite('s_trawler', 0.34);
    if (spt) {
      g.fillStyle = 'rgba(210,228,236,' + (0.2 + 0.4 * lit) + ')'; g.beginPath(); g.ellipse(30, 9, 8 + Math.sin(t * 5) * 2, 2.2, 0, 0, TAU); g.ellipse(-30, 9, 9, 1.8, 0, 0, TAU); g.fill();
      var tw = 100, th = tw * spt.h / spt.w; drawSprite(g, spt, -tw / 2, 11 - th, tw, th, clamp(lit * 0.9 + dawn * 0.7), false);
      BOX.trawler = { x0: o.x - tw / 2 * o.s, x1: o.x + tw / 2 * o.s, y0: o.y + (11 - th) * o.s, y1: o.y + 11 * o.s, a: o.a, tilt: o.tilt };
      g.restore(); return;
    }
    var hull = mix('#0d1418', '#2f5f66', lit * 0.9 + dawn * 0.5), house = mix('#1b2226', '#d9d2bd', lit * 0.9 + dawn * 0.4);
    g.fillStyle = 'rgba(210,228,236,' + (0.2 + 0.4 * lit) + ')'; g.beginPath(); g.ellipse(27, 9, 8 + Math.sin(t * 5) * 2, 2.2, 0, 0, TAU); g.ellipse(-28, 9, 9, 1.8, 0, 0, TAU); g.fill();
    g.fillStyle = hull; g.beginPath(); g.moveTo(-28, -2); g.quadraticCurveTo(4, 2, 33, -8); g.lineTo(24, 9); g.lineTo(-22, 9); g.closePath(); g.fill();
    g.fillStyle = mix('#2c1a0c', '#b5732c', lit); g.fillRect(-27, -3, 54, 1.6);                     // rubbing strake
    g.fillStyle = house; g.fillRect(-15, -17, 17, 14); g.fillStyle = mix('#0d1418', '#3a4046', lit); g.fillRect(-17, -19, 21, 2.4);
    g.fillStyle = 'rgba(255,230,170,0.95)'; g.fillRect(-12, -14, 5, 5); g.fillRect(-5, -14, 4, 5);
    // mast, derrick, rigging
    g.strokeStyle = mix('#0d1418', '#8a8474', lit + dawn); g.lineWidth = 1.3; g.beginPath();
    g.moveTo(-6, -19); g.lineTo(-6, -40); g.moveTo(12, -3); g.lineTo(12, -26); g.moveTo(12, -26); g.lineTo(27, -14); g.moveTo(-6, -40); g.lineTo(12, -26); g.moveTo(-6, -40); g.lineTo(-24, -3); g.stroke();
    g.fillStyle = mix('#1a1408', '#c98a2a', lit); g.fillRect(16, -8, 9, 5);                         // net drum
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-6, -41.5, 1.6, 0, TAU); g.fill();
    g.fillStyle = '#6dffb0'; g.beginPath(); g.arc(28, -8, 1.5, 0, TAU); g.fill();
    g.restore();
    if (o.a > 0.3) glitter(g, o.x - 9 * o.s, o.y + 9 * o.s, '#ffe6aa', t + 1, 6, 0.5 * o.a);
  }

  function drawSkiff(g, n, S, t, lit, south, dawn) {
    if (n.a < 0.01) return;
    var tw = 0.5 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 2.1);
    var vis = n.a * (S.nell.found ? 1 : Math.max(0, tw - 0.55) * 2.2 * (0.35 + 0.65 * south));
    g.save(); g.translate(n.x, n.y + Math.sin(t * 1.7) * 2.6); g.rotate(Math.sin(t * 1.3) * 0.12); g.globalAlpha = Math.min(1, vis);
    if (S.nell.found) {
      g.fillStyle = mix('#0e1215', '#7a5a36', lit * 0.9 + dawn); g.beginPath(); g.moveTo(-10, -1); g.quadraticCurveTo(0, 3, 11, -2); g.lineTo(7, 4); g.lineTo(-7, 4); g.closePath(); g.fill();
      g.fillStyle = mix('#0e1215', '#c8552e', lit * 0.9 + dawn); g.fillRect(-2.2, -7, 4.4, 6);       // lifejacket
      g.fillStyle = mix('#0e1215', '#d8b79a', lit * 0.9 + dawn); g.beginPath(); g.arc(0, -9, 2.1, 0, TAU); g.fill();
      g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.beginPath(); g.moveTo(1.5, -6); g.lineTo(4 + Math.sin(t * 6) * 1.5, -11); g.stroke();
    }
    var tx = S.nell.found ? 4 + Math.sin(t * 6) * 1.5 : 0, ty = S.nell.found ? -12 : -8;
    var halo = g.createRadialGradient(tx, ty, 0, tx, ty, 11); halo.addColorStop(0, 'rgba(255,230,160,' + (0.75 + 0.25 * tw) + ')'); halo.addColorStop(1, 'rgba(255,230,160,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(tx, ty, 11, 0, TAU); g.fill();
    g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(tx, ty, 1.4 + tw * 0.6, 0, TAU); g.fill();
    g.restore();
  }

  function drawRocks(g, pts, lit, dawn, t, storm, lightFromLeft) {
    var k, spr = sprite('s_rocks', 0.52);
    if (spr) {       // the painted rocks, fitted to this cluster's footprint; mirrored so the lit faces look toward the lamp
      var rx0 = pts[0][0], rx1 = pts[pts.length - 1][0], rtop = 999; for (k = 1; k < pts.length - 1; k++) if (pts[k][1] < rtop) rtop = pts[k][1];
      var rw = (rx1 - rx0) * 1.12 + 10, rh = Math.max(240 - rtop + 6, rw * spr.h / spr.w * 1.05); rx0 -= (rx1 - rx0) * 0.06;
      drawSprite(g, spr, rx0 - 5, 241 - rh, rw, rh, clamp(lit + dawn * 0.75), !lightFromLeft);
    } else {
    var base = mix('#04070a', '#2a2a30', dawn * 0.8);
    g.fillStyle = base; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
    g.closePath(); g.fill();
    if (lit > 0.02) {                                   // facets facing the lamp catch the light
      for (k = 1; k < pts.length - 1; k += 2) {
        var pk = pts[k], a = pts[k - 1], b = pts[k + 1];
        var near = lightFromLeft ? a : b, far = lightFromLeft ? b : a;
        g.fillStyle = 'rgba(226,206,160,' + (0.62 * lit) + ')';
        g.beginPath(); g.moveTo(pk[0], pk[1]); g.lineTo(near[0], Math.min(237, near[1] + 2)); g.lineTo(pk[0] + (lightFromLeft ? 1.5 : -1.5), 237); g.closePath(); g.fill();
        g.fillStyle = 'rgba(120,104,84,' + (0.45 * lit) + ')';
        g.beginPath(); g.moveTo(pk[0], pk[1]); g.lineTo(far[0], Math.min(237, far[1] + 2)); g.lineTo(pk[0], 237); g.closePath(); g.fill();
      }
      g.strokeStyle = 'rgba(255,240,200,' + (0.5 * lit) + ')'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(pts[1][0], pts[1][1]);
      for (k = 2; k < pts.length - 1; k++) g.lineTo(pts[k][0], pts[k][1]); g.stroke();
    }
    }
    // surf and spray
    var x0 = pts[0][0], x1 = pts[pts.length - 1][0];
    for (k = 0; k < 9; k++) {
      var sx = x0 + (x1 - x0) * (k / 8);
      g.fillStyle = 'rgba(224,238,244,' + ((0.10 + 0.42 * lit + 0.2 * dawn) * (0.35 + 0.65 * storm)) + ')';
      g.beginPath(); g.ellipse(sx + Math.sin(t * 1.3 + k) * 3, 237 + Math.sin(t * 2 + k + x0) * 1.8, 12 + Math.sin(t * 1.7 + k * 2) * 3, 2.1 + Math.sin(t * 3 + k) * 1.1, 0, 0, TAU); g.fill();
    }
    for (k = 0; k < 4; k++) {
      var ph = (t * 0.42 + k * 0.29 + x0 * 0.01) % 1, bx = x0 + (x1 - x0) * ((k * 0.31 + 0.12) % 1);
      if (ph < 0.6 && storm > 0.2) for (var q = 0; q < 7; q++) {
        var ang = -Math.PI / 2 + (q - 3) * 0.22, rr = ph * 34;
        g.fillStyle = 'rgba(230,242,248,' + ((0.6 - ph) * (0.35 + 0.9 * lit) * storm) + ')';
        g.beginPath(); g.arc(bx + Math.cos(ang) * rr, 236 + Math.sin(ang) * rr + ph * ph * 30, 1.1, 0, TAU); g.fill();
      }
    }
  }

  // ---------- part two: what is out there, and the lifeboat going to it ----------
  var SLIP_Y = 356, boat = { x: 470, y: SLIP_Y, a: 0, face: 1 };
  function drawAct2(g, S, t, v, litS, litN, fl, dawn) {
    var A = S.a2, c = A.cases, got = A.life === 'found' ? A.target : null;
    if (dawn > 0.7) return;
    var showS = clamp(litS * 0.9 + fl), showN = clamp(litN * 0.9 + fl), bob = Math.sin(t * 1.6) * 3.6;
    var buoyX = 380 + Math.min(1, S.tick / 6) * 215, dest = { marker: [706, 247], raft: [690, 270], mob: [buoyX - 14, 260], reef: [178, 250], petrel: [246, 222] };
    if (c.raft && got !== 'raft') {                      // three people in a raft, seen only when something lights them
      g.save(); g.translate(686 + Math.sin(t * 0.5) * 6, 264 + bob); g.globalAlpha = 0.10 + 0.9 * showS;
      var spR = sprite('s_raft', 0.2);
      if (spR) { g.rotate(Math.sin(t * 1.3) * 0.07); g.globalAlpha = 0.2 + 0.8 * showS; var rw = 44, rh = rw * spR.h / spR.w; drawSprite(g, spR, -rw / 2, 6 - rh, rw, rh, showS); BOX.raft = { x0: 686 - 6 - rw / 2, x1: 686 + 6 + rw / 2, y0: 264 + 6 - rh, y1: 270, a: 1 }; g.restore(); g.save(); g.globalAlpha = 0; }
      g.fillStyle = mix('#0a0d10', '#d2552b', showS); g.beginPath(); g.ellipse(0, 0, 11, 3.6, 0, 0, TAU); g.fill();
      g.fillStyle = mix('#0a0d10', '#d8b79a', showS); for (var q = -1; q <= 1; q++) { g.beginPath(); g.arc(q * 5, -4.5, 1.8, 0, TAU); g.fill(); }
      g.restore();
    }
    if (c.petrel && got !== 'petrel') {                  // a yacht standing into the reef
      g.save(); g.translate(236 + Math.sin(t * 0.4) * 4, 214 + bob * 0.7); g.rotate(Math.sin(t * 1.2) * 0.12); g.globalAlpha = 0.10 + 0.9 * showN;
      var spY = sprite('s_yacht', 0.2);
      if (spY) { g.globalAlpha = 0.2 + 0.8 * showN; var yw = 50, yh = yw * spY.h / spY.w; drawSprite(g, spY, -yw / 2, 7 - yh, yw, yh, showN); BOX.yacht = { x0: 236 - 4 - yw / 2, x1: 236 + 4 + yw / 2, y0: 214 + 7 - yh, y1: 221, a: 1 }; g.globalAlpha = 0; }
      g.fillStyle = mix('#080b0e', '#e9e2c9', showN); g.beginPath(); g.moveTo(0, -30); g.lineTo(13, -3); g.lineTo(0, -3); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-2, -24); g.lineTo(-10, -3); g.lineTo(-2, -3); g.closePath(); g.fill();
      g.fillStyle = mix('#080b0e', '#2f5f66', showN); g.beginPath(); g.moveTo(-14, -2); g.lineTo(16, -2); g.lineTo(11, 4); g.lineTo(-10, 4); g.closePath(); g.fill();
      g.restore();
    }
    if (c.mob && got !== 'mob' && !(A.adaSearch && A.life)) {   // a lifebuoy light, carried south on the set
      var bl = Math.sin(t * 5) > 0 ? 1 : 0.2, hb = g.createRadialGradient(buoyX, 252 + bob, 0, buoyX, 252 + bob, 9);
      hb.addColorStop(0, 'rgba(255,214,110,' + 0.9 * bl + ')'); hb.addColorStop(1, 'rgba(255,214,110,0)'); g.fillStyle = hb; g.beginPath(); g.arc(buoyX, 252 + bob, 9, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,90,70,' + (0.25 + 0.75 * clamp(showS + showN)) + ')'; g.lineWidth = 1.6; g.beginPath(); g.arc(buoyX, 254 + bob, 3.2, 0, TAU); g.stroke();
    }
    if (c.marker && got !== 'marker') {                  // Nell, on the post, with a torch going yellow
      g.save(); g.translate(725.5, 203); g.globalAlpha = 0.22 + 0.78 * showS;
      g.fillStyle = mix('#0e1215', '#c8552e', showS); g.fillRect(-2.4, -9, 4.8, 8); g.fillStyle = mix('#0e1215', '#b3262a', showS); g.beginPath(); g.arc(0, -11.5, 2.5, 0, TAU); g.fill();
      g.restore();
      var ty = 0.45 + 0.3 * Math.sin(t * 6) * Math.sin(t * 1.7), ht = g.createRadialGradient(729, 196, 0, 729, 196, 8); ht.addColorStop(0, 'rgba(255,196,90,' + ty + ')'); ht.addColorStop(1, 'rgba(255,196,90,0)');
      g.fillStyle = ht; g.beginPath(); g.arc(729, 196, 8, 0, TAU); g.fill();
      if (litS > 0.6) { var rp = (t * 0.9) % 1; g.strokeStyle = 'rgba(255,240,190,' + (0.7 * (1 - rp)) + ')'; g.lineWidth = 1.2; g.beginPath(); g.arc(725.5, 198, 6 + rp * 22, 0, TAU); g.stroke(); }
    }
    // the lifeboat: at the slip, then out to wherever you sent her, then home
    var tx = 470, ty2 = SLIP_Y, ta = 1;
    if (A.life === 'never') ta = 0.5;
    else if (A.life) { tx = 520; ty2 = SLIP_Y + 8; ta = 0; }
    else if (A.commit != null && dest[A.target]) { var p = clamp((S.tick - A.commit + 0.35) / 2); tx = 470 + (dest[A.target][0] - 470) * p; ty2 = SLIP_Y + (dest[A.target][1] - SLIP_Y) * p; }
    if (Math.abs(tx - 320) < 60) tx = 320 + (tx < 320 ? -60 : 60); if (Math.abs(tx - 640) < 60) tx = 640 + (tx < 640 ? -60 : 60);       // a boat at rest is never cut in half by a window bar
    var kk = 1 - Math.exp(-v.dt * 0.5); if (Math.abs(tx - boat.x) > 2) boat.face = tx > boat.x ? 1 : -1;
    boat.x += (tx - boat.x) * kk; boat.y += (ty2 - boat.y) * kk; boat.a += (ta - boat.a) * (1 - Math.exp(-v.dt * 1.2));
    if (boat.a > 0.02) {
      var sc = 0.45 + (boat.y - HOR) / 230 * 0.95, moving = Math.abs(tx - boat.x) > 3;
      g.save(); g.translate(boat.x, boat.y + Math.sin(t * 2.1) * 4.2 * sc); g.rotate(Math.sin(t * 1.9) * 0.13); g.scale(sc * boat.face, sc); g.globalAlpha = boat.a;
      if (moving) { g.fillStyle = 'rgba(225,240,246,0.5)'; g.beginPath(); g.ellipse(-24, 8, 14 + Math.sin(t * 6) * 3, 2.4, 0, 0, TAU); g.ellipse(20, 7, 7, 2.2, 0, 0, TAU); g.fill(); }
      var spL = sprite('s_lifeboat', 0.16);
      if (spL) { var lw = 84, lh = lw * spL.h / spL.w; drawSprite(g, spL, -lw / 2, 3 - lh, lw, lh, 0.8); BOX.lifeboat = { x0: boat.x - lw / 2 * sc, x1: boat.x + lw / 2 * sc, y0: boat.y + (3 - lh) * sc, y1: boat.y + 3 * sc, a: boat.a }; }
      else {
        g.fillStyle = '#1f3d8a'; g.beginPath(); g.moveTo(-20, -2); g.lineTo(22, -5); g.lineTo(15, 8); g.lineTo(-16, 8); g.closePath(); g.fill();
        g.fillStyle = '#e2671f'; g.fillRect(-19, -4, 39, 3.4); g.fillStyle = '#e9e2c9'; g.fillRect(-9, -15, 15, 11); g.fillStyle = '#0c1220'; g.fillRect(-6, -12, 9, 4);
        g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(-1, -18, 1.8, 0, TAU); g.fill();
      }
      if (moving || A.commit != null) { g.globalCompositeOperation = 'lighter'; var sl = g.createLinearGradient(6, -14, 90, -26); sl.addColorStop(0, 'rgba(255,244,210,0.55)'); sl.addColorStop(1, 'rgba(255,244,210,0)'); g.fillStyle = sl; g.beginPath(); g.moveTo(6, -14); g.lineTo(92, -44 + Math.sin(t * 1.3) * 10); g.lineTo(92, -12 + Math.sin(t * 1.3) * 10); g.closePath(); g.fill(); }
      g.restore();
    }
  }

  // ---------- lightning ----------
  var bolt = null, lastFlash = 0;
  function newBolt() {
    var x = 90 + Math.random() * 780, y = 0, main = [[x, y]], branches = [];
    while (y < HOR - 6) {
      x += (Math.random() - 0.5) * 34; y += 9 + Math.random() * 16; main.push([x, Math.min(y, HOR - 4)]);
      if (Math.random() < 0.28 && y < HOR - 40) {
        var b = [[x, y]], bx = x, by = y, dir = Math.random() < 0.5 ? -1 : 1;
        for (var j = 0; j < 4; j++) { bx += dir * (8 + Math.random() * 16); by += 7 + Math.random() * 12; b.push([bx, by]); }
        branches.push(b);
      }
    }
    return { main: main, branches: branches, x: main[main.length - 1][0] };
  }
  function strokePath(g, p) { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (var j = 1; j < p.length; j++) g.lineTo(p[j][0], p[j][1]); g.stroke(); }

  // ---------- the frame ----------
  function draw(g, v) {
    var t = v.t, S = v.S, dawn = v.dawn || 0, power = v.power == null ? 1 : v.power, x, y, k;
    targets(S); ease(ships.hal, v.dt); ease(ships.ada, v.dt); ease(ships.nell, v.dt);
    var south = (v.lampX - NORTH_X) / (SOUTH_X - NORTH_X); // 0 north .. 1 south
    var storm = 1 - dawn, flash = v.flash || 0, fk = v.reduceFlash ? 0.2 : 1;
    if (flash > lastFlash + 0.3) bolt = newBolt();
    lastFlash = flash;

    // sky
    var sky = g.createLinearGradient(0, 0, 0, HOR + 4);
    sky.addColorStop(0, mix('#02050b', '#1d2946', dawn)); sky.addColorStop(0.6, mix('#0a1522', '#8a5a66', dawn)); sky.addColorStop(1, mix('#17293a', '#f0b071', dawn));
    g.fillStyle = sky; g.fillRect(0, 0, W, HOR + 4);
    if (dawn > 0.15) {
      for (k = 0; k < stars.length; k++) { g.fillStyle = 'rgba(255,255,255,' + stars[k].a * (1 - dawn) * 1.6 * clamp(dawn * 3) + ')'; g.fillRect(stars[k].x, stars[k].y * 0.6, stars[k].r, stars[k].r); }
      var sun = g.createRadialGradient(560, HOR + 6, 2, 560, HOR + 6, 300);
      sun.addColorStop(0, 'rgba(255,214,150,' + 0.85 * dawn + ')'); sun.addColorStop(0.25, 'rgba(255,170,110,' + 0.45 * dawn + ')'); sun.addColorStop(1, 'rgba(255,170,110,0)');
      g.fillStyle = sun; g.fillRect(0, 0, W, HOR + 4);
    }
    // lightning: the bolt, and the clouds it lights from inside
    if (bolt && flash > 0.04) {
      var fg = g.createRadialGradient(bolt.x, 60, 10, bolt.x, 60, 420);
      fg.addColorStop(0, 'rgba(190,210,255,' + 0.55 * flash * fk + ')'); fg.addColorStop(1, 'rgba(190,210,255,0)');
      g.fillStyle = fg; g.fillRect(0, 0, W, HOR + 4);
      if (flash > 0.3) {
        g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
        g.strokeStyle = 'rgba(170,200,255,' + 0.35 * flash * fk + ')'; g.lineWidth = 5; strokePath(g, bolt.main);
        g.strokeStyle = 'rgba(245,250,255,' + Math.min(1, flash * 1.3) * fk + ')'; g.lineWidth = 1.5; strokePath(g, bolt.main);
        g.lineWidth = 0.9; for (k = 0; k < bolt.branches.length; k++) strokePath(g, bolt.branches[k]);
        g.restore();
      }
    }
    // three cloud decks drifting at different speeds
    for (var L = 0; L < 3; L++) {
      var off = (t * (5 + L * 6)) % (W * 2), cl = clouds[L];
      var cc = mix(mix('#0c141d', '#1b2936', L / 2), mix('#5a4652', '#e9a777', L / 2), dawn);
      for (k = 0; k < cl.length; k++) {
        var c = cl[k], cx = ((c.x + off) % (W * 2)) - W * 0.5;
        if (cx < -c.rx || cx > W + c.rx) continue;
        var lightUp = bolt ? flash * fk * clamp(1 - Math.abs(cx - bolt.x) / 380) : 0;
        g.fillStyle = rgba(lightUp > 0.02 ? mix(cc, '#b9c8e6', lightUp * 0.8) : cc, c.a * (0.55 + 0.45 * storm) + lightUp * 0.25);
        g.beginPath(); g.ellipse(cx, c.y, c.rx, c.ry, 0, 0, TAU); g.fill();
      }
    }
    // gulls at first light
    if (dawn > 0.5) {
      g.strokeStyle = 'rgba(30,26,34,' + (dawn - 0.5) * 1.6 + ')'; g.lineWidth = 1.1;
      for (k = 0; k < gulls.length; k++) { var u = gulls[k], gx = (u.x + t * u.v) % (W + 40) - 20, fl = Math.sin(t * 5 + u.p) * 3 * u.s; g.beginPath(); g.moveTo(gx - 6 * u.s, u.y + fl); g.quadraticCurveTo(gx - 3 * u.s, u.y - 3 * u.s, gx, u.y); g.quadraticCurveTo(gx + 3 * u.s, u.y - 3 * u.s, gx + 6 * u.s, u.y + fl); g.stroke(); }
    }

    // the painted night: one gouache plate of sky and sea from the same set as the portraits. The code keeps everything that moves.
    var plate = art('bg_sea'), pa = plate ? clamp(1 - dawn * 1.15) * 0.94 : 0;
    if (pa > 0.01) {
      g.globalAlpha = pa; g.drawImage(plate, -8 + Math.sin(t * 0.05) * 6, 0, W + 16, H); g.globalAlpha = 1;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.30 * pa; g.drawImage(plate, -8 + Math.sin(t * 0.05) * 6, 0, W + 16, H); g.restore();       // the painted clouds and waves, brought up so the sky is not a dark blank
      g.fillStyle = 'rgba(96,128,160,' + 0.10 * pa + ')'; g.fillRect(0, 0, W, H);
      if (flash * fk > 0.03) { g.fillStyle = 'rgba(190,205,235,' + flash * fk * 0.16 + ')'; g.fillRect(0, 0, W, HOR + 6); }
    }

    // headland with the village: home
    g.fillStyle = mix('#060b11', '#3b2f3c', dawn);
    g.beginPath(); g.moveTo(headland[0][0], headland[0][1]); for (k = 1; k < headland.length; k++) g.lineTo(headland[k][0], headland[k][1]); g.closePath(); g.fill();
    for (k = 0; k < village.length; k++) { g.fillStyle = 'rgba(255,196,110,' + (0.55 + 0.35 * Math.sin(t * 1.3 + village[k].p)) * (1 - dawn * 0.8) + ')'; g.fillRect(village[k].x, village[k].y, 1.6, 1.4); }

    // sea: long swells, darker toward the glass
    for (var row = 0; row < 24; row++) {
      y = HOR + row * row * 0.36 + row * 2.2; var amp = (1.2 + row * 0.46) * (0.3 + 0.7 * storm), sp = 0.7 + row * 0.07, shade = row / 23;
      g.fillStyle = mix(mix('#16303f', '#050c13', shade), mix('#e0a070', '#27455a', shade), dawn);
      g.globalAlpha = 1 - pa * 0.80;       // over the painted sea the swells are a thin moving glaze, not a repaint
      g.beginPath(); g.moveTo(0, H); g.lineTo(0, y);
      for (x = 0; x <= W; x += 12) g.lineTo(x, y + Math.sin(x * 0.021 * (1.4 - shade * 0.6) + t * sp + row * 1.7) * amp + Math.sin(x * 0.049 + t * sp * 1.6 + row) * amp * 0.45);
      g.lineTo(W, H); g.fill(); g.globalAlpha = 1;
      if (row % 2 === 0 && row > 1) {                   // foam on the crests
        g.strokeStyle = 'rgba(214,230,236,' + (0.09 + 0.13 * shade) * (0.3 + 0.7 * storm) + ')'; g.lineWidth = 1.2 + shade * 1.4; g.lineCap = 'round'; g.beginPath();       // foam as short brush marks
        for (x = (row * 53) % 90; x < W; x += 90 + row * 3) { var fx = x + Math.sin(t * 0.6 + row) * 20, fy = y + Math.sin(fx * 0.021 * (1.4 - shade * 0.6) + t * sp + row * 1.7) * amp - 0.5; g.moveTo(fx, fy); g.lineTo(fx + 16 + row, fy + 0.6); }
        g.stroke();
      }
    }
    if (dawn > 0.2) { for (k = 0; k < 16; k++) { g.fillStyle = 'rgba(255,214,150,' + (0.28 * dawn * (1 - k / 16)) + ')'; var gw = 40 - k * 1.6 + Math.sin(t * 2 + k) * 8; g.fillRect(560 - gw / 2 + Math.sin(t + k * 1.3) * 5, HOR + 5 + k * 7, gw, 1.4); } }

    // the sweep: every eight seconds a pale band crosses the sea from north to south
    var swx = -160 + ((t / 8) % 1) * 1280, swk = (v.reduceFlash ? 0.5 : 1) * power * (1 - dawn);
    function sw(x) { var d = (x - swx) / 120; return Math.exp(-d * d) * 0.6 * swk; }
    if (swk > 0.03) {
      var sg = g.createLinearGradient(swx - 150, 0, swx + 150, 0); sg.addColorStop(0, 'rgba(255,240,200,0)'); sg.addColorStop(0.5, 'rgba(255,240,200,' + 0.085 * swk + ')'); sg.addColorStop(1, 'rgba(255,240,200,0)');
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = sg; g.beginPath(); g.moveTo(swx - 150, HOR); g.lineTo(swx + 150, HOR); g.lineTo(swx + 260, H); g.lineTo(swx - 260, H); g.closePath(); g.fill();
      for (k = 0; k < 16; k++) { var cx2 = swx + Math.sin(k * 7.7) * 130, cy2 = HOR + 14 + ((k * 37) % 150); g.fillStyle = 'rgba(255,246,214,' + 0.16 * swk * (0.5 + 0.5 * Math.sin(t * 5 + k)) + ')'; g.fillRect(cx2, cy2, 10 + (k % 3) * 5, 1); }
      g.restore();
    }
    // north channel: buoys and the reef that waits for a ferry without a lamp
    var bl = Math.sin(t * 2.2) > 0.2 ? 1 : 0.15, north = clamp(1 - south);
    var soft = false && g.filter !== undefined;       // canvas blur costs too many frames at window size; the grain and the painted plate carry the look if (soft) g.filter = 'blur(0.7px)';       // painted, not vector: no knife edges on the rocks
    drawRocks(g, reef, clamp(0.5 * north * power + flash * fk * 0.7 + sw(90)), dawn, t, storm * 0.6, false); if (soft) g.filter = 'none';
    buoy(g, 178, 232, '#ff4d3d', bl, t, north * power); buoy(g, 262, 246, '#55f0a0', 1.15 - bl, t, north * power);

    // south gap
    var lit = clamp(south) * power;
    if (soft) g.filter = 'blur(0.7px)';
    drawRocks(g, rocks[0], clamp(lit + flash * fk * 0.7 + sw(660)), dawn, t, storm, true);
    drawRocks(g, rocks[1], clamp(lit + flash * fk * 0.7 + sw(845)), dawn, t, storm, true);
    if (soft) g.filter = 'none';
    g.fillStyle = mix('#05080b', '#8f8672', lit * 0.8 + dawn * 0.4); g.fillRect(724, 203, 2.6, 32); g.fillRect(719, 203, 12.6, 3.6);
    g.fillStyle = 'rgba(255,90,70,' + (0.25 + 0.6 * lit) + ')'; g.fillRect(721, 204, 2, 1.6);

    // vessels
    var reveal = flash * fk * 0.85;                    // lightning shows you what the dark was hiding
    drawHalcyon(g, ships.hal, t, clamp(north * 0.55 * power + dawn * 0.6 + reveal + sw(ships.hal.x)), dawn);
    drawTrawler(g, ships.ada, t, clamp(lit * 0.9 * clamp(1 - Math.abs(ships.ada.x - SOUTH_X) / 170) + north * 0.5 * power * clamp(1 - Math.abs(ships.ada.x - NORTH_X) / 260)) + dawn * 0.6 + reveal + sw(ships.ada.x), dawn);
    if (S.hal.done === 'aground' && dawn < 0.5) {       // distress flare
      var fl2 = (t * 0.33) % 1, fxx = ships.hal.x + 10, fyy = ships.hal.y - 28 - fl2 * 110 + fl2 * fl2 * 30;
      var fh = g.createRadialGradient(fxx, fyy, 0, fxx, fyy, 26); fh.addColorStop(0, 'rgba(255,80,60,' + (1 - fl2) + ')'); fh.addColorStop(1, 'rgba(255,80,60,0)');
      g.fillStyle = fh; g.beginPath(); g.arc(fxx, fyy, 26, 0, TAU); g.fill();
    }
    if (S.act !== 2 && S.hal.mob && S.hal.done !== 'aground' && dawn < 0.5) {       // a man overboard: his lifebuoy light, and a red flare from the ferry while she is still out there
      var mbx = 392 + Math.sin(t * 0.31) * 9, mby = 252 + Math.sin(t * 1.5) * 2.4, mba = 0.55 + 0.45 * Math.sin(t * 5.2);
      var mh = g.createRadialGradient(mbx, mby - 3, 0, mbx, mby - 3, 8); mh.addColorStop(0, 'rgba(255,196,96,' + 0.9 * mba + ')'); mh.addColorStop(1, 'rgba(255,196,96,0)');
      g.fillStyle = mh; g.beginPath(); g.arc(mbx, mby - 3, 8, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(232,96,60,0.9)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(mbx, mby, 3.6, 1.5, 0, 0, TAU); g.stroke();
      glitter(g, mbx, mby, '#ffc460', t, 3, 0.35 * mba);
      if (!S.hal.done) {
        var mf = (t * 0.27) % 1, mfx = ships.hal.x + 6, mfy = ships.hal.y - 24 - mf * 96 + mf * mf * 26;
        var mfh = g.createRadialGradient(mfx, mfy, 0, mfx, mfy, 20); mfh.addColorStop(0, 'rgba(255,70,50,' + (1 - mf) * ships.hal.a + ')'); mfh.addColorStop(1, 'rgba(255,70,50,0)');
        g.fillStyle = mfh; g.beginPath(); g.arc(mfx, mfy, 20, 0, TAU); g.fill();
      }
    }
    if (S.act !== 2 && S.nell.wrecked && S.nell.found && dawn < 0.6) {       // the skiff is gone: one small torch, high on the south marker
      var tk = 0.5 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 1.9), th = g.createRadialGradient(706, 228, 0, 706, 228, 9);
      th.addColorStop(0, 'rgba(255,214,120,' + (0.35 + 0.6 * tk) + ')'); th.addColorStop(1, 'rgba(255,214,120,0)');
      g.fillStyle = th; g.beginPath(); g.arc(706, 228, 9, 0, TAU); g.fill();
      g.fillStyle = 'rgba(8,10,12,0.95)'; g.beginPath(); g.arc(706, 231, 2.1, 0, TAU); g.fill(); g.fillRect(704.6, 232, 2.8, 5.5);
    }
    drawSkiff(g, ships.nell, S, t, clamp(lit + reveal * 0.6), clamp(south), dawn);
    if (S.act !== 2 && S.nell.found && !S.nell.done && south > 0.85 && power > 0.5) {      // the beam has her
      var rp = (t * 0.9) % 1; g.strokeStyle = 'rgba(255,240,190,' + (0.7 * (1 - rp)) + ')'; g.lineWidth = 1.2; g.beginPath(); g.arc(ships.nell.x, ships.nell.y - 6, 6 + rp * 22, 0, TAU); g.stroke();
    }
    // depth: low mist drifting across the middle distance (two bands, opposite ways), so far vessels sit behind air
    for (var mb = 0; mb < 2; mb++) {
      var mx = ((t * (mb ? -9 : 14) + mb * 420) % (W + 520) + (W + 520)) % (W + 520) - 260, my = HOR + 16 + mb * 30;
      var mg = g.createRadialGradient(mx, my, 10, mx, my, 250); mg.addColorStop(0, 'rgba(150,170,186,' + 0.10 * storm + ')'); mg.addColorStop(1, 'rgba(150,170,186,0)');
      g.save(); g.transform(1, 0, 0, 0.16, 0, my * 0.84); g.fillStyle = mg; g.fillRect(mx - 260, my - 260, 520, 520); g.restore();
    }
    // depth: the near swell under the glass, bigger and quicker than the far rows, with a torn foam edge
    for (var nb = 0; nb < 2; nb++) {
      var ny = 330 + nb * 22, nsp = 0.9 + nb * 0.5, nam = (5 + nb * 3) * (0.35 + 0.65 * storm);
      g.beginPath(); g.moveTo(0, H);
      for (x = 0; x <= W; x += 16) g.lineTo(x, ny + Math.sin(x * 0.011 + t * nsp + nb * 2) * nam + Math.sin(x * 0.031 - t * nsp * 1.7) * nam * 0.35);
      g.lineTo(W, H); g.closePath(); g.fillStyle = 'rgba(5,13,22,' + (0.16 + nb * 0.12) * (1 - dawn * 0.8) + ')'; g.fill();
      g.strokeStyle = 'rgba(214,230,238,' + (0.10 + 0.07 * nb) * (0.4 + 0.6 * storm) + ')'; g.lineWidth = 1 + nb * 0.6; g.setLineDash([22 + nb * 10, 34 + nb * 8]); g.lineDashOffset = -t * (18 + nb * 16);
      g.beginPath(); for (x = 0; x <= W; x += 16) { var fy = ny + Math.sin(x * 0.011 + t * nsp + nb * 2) * nam + Math.sin(x * 0.031 - t * nsp * 1.7) * nam * 0.35; if (x) g.lineTo(x, fy); else g.moveTo(x, fy); }
      g.stroke(); g.setLineDash([]);
    }
    if (S.act === 2 && S.a2) drawAct2(g, S, t, v, lit, north * power, reveal, dawn);

    // the lamp: a slow breathing beam, its pool on the water, and the rain it catches
    var bx = v.lampX + Math.sin(t * 0.8) * 16, by = 222, beamA = power * (1 - dawn) * (0.94 + 0.06 * Math.sin(t * 31)) * (v.strobe ? ((t * 0.9) % 1 < 0.62 ? 1 : 0.06) : 1);
    // every transmission is paid for in light: the beam pales and shortens as the fuel goes, and gutters when you key the set
    var fuel = v.fuel == null ? 1 : clamp(v.fuel), cough = (v.tx != null && v.tx < 1.5) ? (1 - v.tx / 1.5) : 0;
    beamA *= (0.50 + 0.50 * fuel) * (1 - cough * (0.55 + 0.35 * Math.sin(v.tx * 41) * Math.sin(v.tx * 13)));
    var reach = 1.02 + 0.33 * fuel;
    if (beamA > 0.02) {
      g.save(); g.globalCompositeOperation = 'lighter';
      var dx = bx - 480, dy = by + 60, ex = 480 + dx * reach, ey = dy * reach - 60;
      // amber, and soft at the edges, as in the paintings: a wide faint halo, the body of the beam, a bright core
      var halo2 = g.createLinearGradient(480, -60, ex, ey);
      halo2.addColorStop(0, 'rgba(255,196,110,' + 0.16 * beamA + ')'); halo2.addColorStop(0.8, 'rgba(255,186,96,' + 0.06 * beamA + ')'); halo2.addColorStop(1, 'rgba(255,186,96,0)');
      g.fillStyle = halo2; g.beginPath(); g.moveTo(456, -60); g.lineTo(504, -60); g.lineTo(ex + 150, ey); g.lineTo(ex - 150, ey); g.fill();
      var beam = g.createLinearGradient(480, -60, ex, ey);
      beam.addColorStop(0, 'rgba(255,214,140,' + 0.50 * beamA + ')'); beam.addColorStop(0.7, 'rgba(255,200,120,' + 0.22 * beamA + ')'); beam.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = beam; g.beginPath(); g.moveTo(468, -60); g.lineTo(492, -60); g.lineTo(ex + 98, ey); g.lineTo(ex - 98, ey); g.fill();
      var mid = g.createLinearGradient(480, -60, ex, ey);
      mid.addColorStop(0, 'rgba(255,226,160,' + 0.30 * beamA + ')'); mid.addColorStop(0.75, 'rgba(255,214,140,' + 0.10 * beamA + ')'); mid.addColorStop(1, 'rgba(255,214,140,0)');
      g.fillStyle = mid; g.beginPath(); g.moveTo(473, -60); g.lineTo(487, -60); g.lineTo(ex + 62, ey); g.lineTo(ex - 62, ey); g.fill();
      var core = g.createLinearGradient(480, -60, ex, ey);
      core.addColorStop(0, 'rgba(255,246,214,' + 0.34 * beamA + ')'); core.addColorStop(0.6, 'rgba(255,236,180,0)');
      g.fillStyle = core; g.beginPath(); g.moveTo(476, -60); g.lineTo(484, -60); g.lineTo(ex + 30, ey); g.lineTo(ex - 30, ey); g.fill();
      var pr = 96 + 64 * fuel, pool = g.createRadialGradient(bx, by + 8, 4, bx, by + 8, pr);
      pool.addColorStop(0, 'rgba(255,222,150,' + 0.44 * beamA + ')'); pool.addColorStop(0.6, 'rgba(255,206,128,' + 0.16 * beamA + ')'); pool.addColorStop(1, 'rgba(255,206,128,0)');
      g.fillStyle = pool; g.beginPath(); g.ellipse(bx, by + 8, pr, pr * 0.25, 0, 0, TAU); g.fill();
      for (k = 0; k < 40; k++) { var px = bx + Math.sin(k * 12.9) * (pr * 0.8), py = by - 4 + ((k * 7.3) % 40); g.fillStyle = 'rgba(255,246,214,' + (0.20 * beamA * (0.5 + 0.5 * Math.sin(t * 4.1 + k * 2.3))) + ')'; g.fillRect(px + Math.sin(t * 1.2 + k) * 4, py, 9 + (k % 4) * 3, 0.9); }
      g.restore();
    }

    // rain, brighter where it crosses the beam
    if (storm > 0.05) {
      var slope = (bx - 480) / (by + 60 + 60);
      for (var pass = 0; pass < 2; pass++) {
        g.strokeStyle = pass ? 'rgba(255,240,205,' + 0.72 * storm * beamA + ')' : 'rgba(170,200,222,' + 0.22 * storm + ')';
        g.lineWidth = pass ? 1.5 : 0.9; g.beginPath();
        for (k = 0; k < rain.length; k++) {
          var r = rain[k];
          if (!pass) { r.y += r.v * v.dt * (0.7 + r.z * 0.6); r.x -= r.v * 0.3 * v.dt; if (r.y > H) { r.y = -20; r.x = Math.random() * (W + 160); } }
          var inBeam = Math.abs(r.x - (480 + slope * (r.y + 60))) < 26 + r.y * 0.28;
          if ((pass === 1) !== inBeam) continue;
          g.moveTo(r.x, r.y); g.lineTo(r.x - r.l * 0.3, r.y + r.l);
        }
        g.stroke();
      }
    }
    // whole-scene flash
    if (flash > 0.01) { g.fillStyle = 'rgba(200,220,255,' + flash * (v.reduceFlash ? 0.05 : 0.22) + ')'; g.fillRect(0, 0, W, H); }

    // the lantern room: glass, iron, and the sill
    var vg = g.createRadialGradient(W / 2, H / 2 - 20, 170, W / 2, H / 2, 600);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    if (!v.noFrame) {
      if (storm > 0.1) {                                 // water running down the glass
        g.strokeStyle = 'rgba(190,215,235,' + 0.16 * storm + ')'; g.lineWidth = 1.2; g.lineCap = 'round'; g.beginPath();
        for (k = 0; k < drops.length; k++) { var d = drops[k]; d.y += d.v * v.dt * (0.6 + 0.4 * Math.sin(t + d.p)); if (d.y > H) { d.y = -10; d.x = Math.random() * W; } g.moveTo(d.x + Math.sin(d.y * 0.07 + d.p) * 2, d.y); g.lineTo(d.x + Math.sin((d.y + d.l) * 0.07 + d.p) * 2, d.y + d.l); }
        g.stroke(); g.lineCap = 'butt';
      }
      var iron = mix('#04070a', '#1a1614', dawn * 0.5), edge = 'rgba(232,190,120,' + (0.10 + 0.14 * power) + ')';
      g.fillStyle = iron;
      g.fillRect(0, 0, W, 9); g.fillRect(0, 0, 9, H); g.fillRect(W - 9, 0, 9, H);
      g.fillRect(W / 3 - 4, 0, 8, H); g.fillRect(2 * W / 3 - 4, 0, 8, H);
      g.fillStyle = edge; g.fillRect(W / 3 + 4, 9, 0.8, H - 60); g.fillRect(2 * W / 3 + 4, 9, 0.8, H - 60); g.fillRect(9, 9, 0.8, H - 60);
      for (k = 0; k < 9; k++) { g.fillStyle = 'rgba(232,190,120,0.16)'; g.beginPath(); g.arc(W / 3, 26 + k * 40, 1.3, 0, TAU); g.arc(2 * W / 3, 26 + k * 40, 1.3, 0, TAU); g.fill(); }
      // lamp housing above the window: brass, with the lens glow
      var hx = 480;
      g.fillStyle = iron; g.beginPath(); g.moveTo(hx - 92, 0); g.quadraticCurveTo(hx, 34, hx + 92, 0); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(232,190,120,' + (0.25 + 0.3 * power) + ')'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(hx - 92, 0.6); g.quadraticCurveTo(hx, 34.6, hx + 92, 0.6); g.stroke();
      var lens = g.createRadialGradient(hx, 4, 0, hx, 4, 60); lens.addColorStop(0, 'rgba(255,240,200,' + 0.75 * power * (1 - dawn) + ')'); lens.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = lens; g.beginPath(); g.arc(hx, 4, 60, 0, TAU); g.fill();
      // sill, with the keeper's things in silhouette
      var sill = g.createLinearGradient(0, H - 26, 0, H); sill.addColorStop(0, mix('#0b0d0e', '#2a1f18', 0.5)); sill.addColorStop(1, '#030405');
      g.fillStyle = sill; g.fillRect(0, H - 24, W, 24);
      g.fillStyle = 'rgba(232,190,120,' + (0.18 + 0.2 * power) + ')'; g.fillRect(0, H - 24, W, 0.9);
      g.fillStyle = '#030405';
      g.fillRect(70, H - 44, 2.4, 22); g.beginPath(); g.ellipse(71, H - 48, 5, 7, 0, 0, TAU); g.fill(); g.fillRect(60, H - 24.5, 22, 2.5);                 // microphone
      g.fillRect(852, H - 37, 16, 14); g.beginPath(); g.arc(870, H - 30, 5, -1.2, 1.2); g.lineWidth = 2; g.strokeStyle = '#030405'; g.stroke();             // mug
      g.beginPath(); g.moveTo(760, H - 24); g.lineTo(766, H - 31); g.lineTo(812, H - 31); g.lineTo(818, H - 24); g.closePath(); g.fill();                  // logbook
      if (power > 0.3 && dawn < 0.6) { g.strokeStyle = 'rgba(200,210,220,0.14)'; g.lineWidth = 1; g.beginPath(); for (k = 0; k < 2; k++) { g.moveTo(857 + k * 6, H - 39); g.bezierCurveTo(853 + k * 6 + Math.sin(t * 1.4 + k) * 4, H - 48, 862 + k * 6 + Math.sin(t * 1.1 + k) * 4, H - 54, 858 + k * 6, H - 64); } g.stroke(); }
      // names on the glass
      g.font = '600 10.5px ui-monospace, Consolas, monospace'; g.textAlign = 'center';
      var la = clamp(1 - dawn * 2.2);          // the names fade out with the night
      if (!v.noLabels) {
        g.fillStyle = 'rgba(232,190,120,' + (0.38 + 0.5 * north) * la + ')'; g.fillText('NORTH CHANNEL', NORTH_X, H - 34);
        g.fillStyle = 'rgba(232,190,120,' + (0.38 + 0.5 * clamp(south)) * la + ')'; g.fillText('SOUTH GAP', SOUTH_X, H - 34);
      }
      // transmitting: rings leave the microphone on the sill and the lamp housing answers
      if (v.tx != null && v.tx < 1.6) {
        for (k = 0; k < 4; k++) { var tp = v.tx - k * 0.22; if (tp < 0 || tp > 1) continue; g.strokeStyle = 'rgba(255,106,85,' + (0.85 * (1 - tp)) + ')'; g.lineWidth = 1.6; g.beginPath(); g.arc(71, H - 48, 6 + tp * 70, -2.5, -0.6); g.stroke(); }
        g.fillStyle = 'rgba(255,106,85,' + clamp(1.4 - v.tx) + ')'; g.beginPath(); g.arc(71, H - 56, 2.2, 0, TAU); g.fill();
      }
    }
    if (power < 1) { g.fillStyle = 'rgba(0,0,0,' + (1 - power) * 0.55 + ')'; g.fillRect(0, 0, W, H); }
    var gr = grain(); if (gr) { g.globalAlpha = 0.72; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  }
  var grainPat = null, grainTried = false;
  function grain() {       // a small tile of soft speckle and short brush marks, made once
    if (grainTried) return grainPat; grainTried = true;
    try {
      var c = document.createElement('canvas'); c.width = 160; c.height = 160; var x = c.getContext('2d'), r = rng(4242), i;
      for (i = 0; i < 2600; i++) { var v = r(); x.fillStyle = v > 0.5 ? 'rgba(255,244,220,' + (0.02 + r() * 0.05) + ')' : 'rgba(0,6,12,' + (0.03 + r() * 0.07) + ')'; x.fillRect(r() * 160, r() * 160, 1 + r() * 1.6, 1 + r() * 1.2); }
      for (i = 0; i < 90; i++) { x.strokeStyle = r() > 0.5 ? 'rgba(255,240,214,' + (0.015 + r() * 0.03) + ')' : 'rgba(0,8,14,' + (0.02 + r() * 0.04) + ')'; x.lineWidth = 0.6 + r() * 1.4; var bx = r() * 160, by = r() * 160, bl = 8 + r() * 26; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + bl, by + (r() - 0.5) * 3); x.stroke(); }
      grainPat = g0(c);
    } catch (e) { grainPat = null; }
    return grainPat;
  }
  function g0(c) { var t = document.createElement('canvas').getContext('2d'); return t.createPattern(c, 'repeat'); }

  function buoy(g, x, y, col, a, t, lit) {
    var by = y + Math.sin(t * 1.5 + x) * 2.2, tl = Math.sin(t * 1.2 + x) * 0.12;
    g.save(); g.translate(x, by); g.rotate(tl);
    g.fillStyle = mix('#0a0f14', col, 0.25 + 0.4 * lit); g.beginPath(); g.moveTo(-4, 0); g.lineTo(4, 0); g.lineTo(2, -9); g.lineTo(-2, -9); g.closePath(); g.fill();
    g.fillStyle = '#0a0f14'; g.fillRect(-0.7, -15, 1.4, 6);
    var al = clamp(a), halo = g.createRadialGradient(0, -16, 0, 0, -16, 9); halo.addColorStop(0, rgba(col, 0.9 * al)); halo.addColorStop(1, rgba(col, 0));
    g.fillStyle = halo; g.beginPath(); g.arc(0, -16, 9, 0, TAU); g.fill();
    g.restore();
    if (a > 0.5) glitter(g, x, by, col, t, 4, 0.4);
  }

  // ---- cinematic cut-ins: a painted frame, moved and lit in code, over the lamp-room window for a few seconds ----
  var ART;
  function art(key) {
    if (!ART) ART = {};
    if (ART[key] === undefined) {
      ART[key] = null;
      if (typeof Image !== 'undefined') { var im = new Image(); im.onload = function () { ART[key] = im; }; im.onerror = function () { ART[key] = false; }; im.src = 'art/' + key + '.jpg'; }
    }
    return ART[key];
  }
  var BEATS = {
    nell:      { img: 'v_nell', cap: 'THE LAMP FINDS HER',              sub: 'South Gap. One oar. One torch.',               fx: 610, fy: 372, tone: 'warm' },
    wreck:     { img: 'c_wreck', cap: 'THE SKIFF IS GONE',              sub: 'The lamp was somewhere else.',                 fx: 330, fy: 150, tone: 'dark' },
    reef:      { img: 'c_reef', cap: 'HALCYON STRIKES THE NORTH REEF',  sub: 'Thirty-one passengers. No light to steer by.', fx: 600, fy: 300, tone: 'red' },
    overboard: { img: 'c_mob',  cap: 'MAN OVERBOARD',                   sub: 'Halcyon was still waiting on your lamp.',      fx: 300, fy: 380, tone: 'red' },
    launch:    { img: 'v_life', cap: 'THE LIFEBOAT IS AWAY',            sub: 'One boat. One run.',                           fx: 650, fy: 230, tone: 'cold' }
  };
  var BEAT_LEN = 4.6;
  function preload() { sprite('s_rocks', 0.52); sprite('s_ferry', 0.34); sprite('s_trawler', 0.34); sprite('s_lifeboat', 0.16); sprite('s_raft', 0.2); sprite('s_yacht', 0.2); art('bg_sea'); art('v_nell'); art('v_life'); art('c_wreck'); art('c_mob'); art('c_reef'); }
  /* b: { kind, t (seconds since it began), reduce }. Returns false when the cut-in has finished. */
  function beat(g, b) {
    var B = BEATS[b.kind]; if (!B || b.t >= BEAT_LEN) return false;
    var p = b.t / BEAT_LEN, a = clamp(b.t / 0.45) * clamp((BEAT_LEN - b.t) / 0.7), im = art(B.img), k, still = !!b.reduce;
    var fw = 600, fh = 360, fx0 = (W - fw) / 2, fy0 = (H - fh) / 2 - 2, sx = fw / 960, sy = fh / 576;       // painting space is 960 x 576 (the 640 x 384 file, times 1.5)
    g.save();
    g.fillStyle = 'rgba(1,3,6,' + 0.72 * a + ')'; g.fillRect(0, 0, W, H);
    g.globalAlpha = a;
    var shake = (!still && (b.kind === 'reef') && b.t > 0.5 && b.t < 2.2) ? (2.2 - b.t) * 3.2 : 0;
    g.translate(fx0 + (shake ? Math.sin(b.t * 57) * shake : 0), fy0 + (shake ? Math.cos(b.t * 43) * shake * 0.7 : 0));
    g.beginPath(); g.rect(0, 0, fw, fh); g.clip();
    g.fillStyle = '#05080c'; g.fillRect(0, 0, fw, fh);
    // the painting, pushed in slowly towards what matters
    var z = still ? 1.06 : 1.03 + 0.11 * p, bob = (!still && b.kind === 'launch') ? Math.sin(b.t * 2.4) * 5 : 0, tilt = (!still && b.kind === 'reef') ? clamp((b.t - 0.5) / 1.6) * 0.055 : (!still && b.kind === 'launch') ? Math.sin(b.t * 1.2) * 0.012 : 0;
    g.save();
    g.translate(B.fx * sx, B.fy * sy + bob); g.rotate(tilt); g.scale(z, z); g.translate(-B.fx * sx, -B.fy * sy);
    if (im) g.drawImage(im, 0, 0, fw, fh);
    else { var bg = g.createLinearGradient(0, 0, 0, fh); bg.addColorStop(0, '#0a1420'); bg.addColorStop(1, '#03070b'); g.fillStyle = bg; g.fillRect(0, 0, fw, fh); }
    g.scale(sx, sy);
    g.globalCompositeOperation = 'lighter';
    if (b.kind === 'wreck') {
      // no beam here: one torch, guttering at the top of the post, and spray coming off the rocks under her
      var wf = 0.55 + 0.45 * Math.sin(b.t * 12) * Math.sin(b.t * 4.3), wg = g.createRadialGradient(375, 105, 0, 375, 105, 120);
      wg.addColorStop(0, 'rgba(255,196,96,' + 0.6 * wf + ')'); wg.addColorStop(1, 'rgba(255,196,96,0)'); g.fillStyle = wg; g.beginPath(); g.arc(375, 105, 120, 0, TAU); g.fill();
      if (!still) for (k = 0; k < 22; k++) { var wq = (b.t * (0.6 + (k % 5) * 0.12) + k * 0.41) % 1, wx = 250 + (k * 53 % 330) + wq * 30, wy = 400 - Math.sin(wq * 3.14) * (60 + (k % 6) * 14); g.fillStyle = 'rgba(232,242,248,' + 0.5 * (1 - wq) + ')'; g.fillRect(wx, wy, 3, 3); }
    } else if (b.kind === 'nell') {
      // the beam: swings down from the tower until it lies across the skiff
      var on = clamp((b.t - 0.5) / 1.5), e = on * on * (3 - 2 * on);
      var ang = -0.16 + e * 0.50, ox = 136, oy = 143, len = 620, wd = 0.11;
      var cone = g.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len);
      cone.addColorStop(0, 'rgba(255,214,140,' + 0.55 * (0.35 + 0.65 * e) + ')'); cone.addColorStop(1, 'rgba(255,214,140,0)');
      g.fillStyle = cone; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(ang - wd) * len, oy + Math.sin(ang - wd) * len); g.lineTo(ox + Math.cos(ang + wd) * len, oy + Math.sin(ang + wd) * len); g.closePath(); g.fill();
      var glow = g.createRadialGradient(610, 372, 0, 610, 372, 150); glow.addColorStop(0, 'rgba(255,222,150,' + 0.42 * e + ')'); glow.addColorStop(1, 'rgba(255,222,150,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(610, 372, 150, 0, TAU); g.fill();
      var fl = 0.6 + 0.4 * Math.sin(b.t * 13) * Math.sin(b.t * 5.1), tg = g.createRadialGradient(642, 300, 0, 642, 300, 30);       // her torch
      tg.addColorStop(0, 'rgba(255,190,90,' + 0.75 * fl + ')'); tg.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = tg; g.beginPath(); g.arc(642, 300, 30, 0, TAU); g.fill();
      if (!still) for (k = 0; k < 14; k++) { var gx = 470 + ((k * 61 + b.t * 40) % 300), gy = 392 + (k * 37 % 120), ga = e * (0.5 + 0.5 * Math.sin(b.t * 6 + k * 1.7)); g.fillStyle = 'rgba(255,230,170,' + 0.5 * clamp(ga) + ')'; g.fillRect(gx, gy, 9, 1.6); }
    } else if (b.kind === 'reef' || b.kind === 'overboard') {
      // the painted flare burns: its glow breathes over the water, and (overboard) the lifebuoy's light flickers
      var fr = clamp((b.t - 0.4) / 0.5) * (0.62 + 0.38 * Math.sin(b.t * 9)), flx = b.kind === 'reef' ? 468 : 600, fly = b.kind === 'reef' ? 158 : 85;
      var rg = g.createRadialGradient(flx, fly, 0, flx, fly, 300); rg.addColorStop(0, 'rgba(255,80,50,' + 0.5 * fr + ')'); rg.addColorStop(0.5, 'rgba(255,70,45,' + 0.14 * fr + ')'); rg.addColorStop(1, 'rgba(255,70,45,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(flx, fly, 300, 0, TAU); g.fill();
      if (b.kind === 'overboard') {
        var bl = 0.5 + 0.5 * Math.sin(b.t * 15) * Math.sin(b.t * 3.7), bgl = g.createRadialGradient(248, 393, 0, 248, 393, 70);
        bgl.addColorStop(0, 'rgba(255,200,110,' + 0.6 * bl + ')'); bgl.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = bgl; g.beginPath(); g.arc(248, 393, 70, 0, TAU); g.fill();
      } else if (!still) {
        for (k = 0; k < 24; k++) { var rq = (b.t * (0.7 + (k % 5) * 0.14) + k * 0.37) % 1, rx2 = 590 + (k * 41 % 230) + rq * 26, ry2 = 372 - Math.sin(rq * 3.14) * (70 + (k % 7) * 13); g.fillStyle = 'rgba(235,245,250,' + 0.5 * (1 - rq) + ')'; g.fillRect(rx2, ry2, 3, 3); }
        if (b.t > 0.45 && b.t < 0.75) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, 960, 576); }       // the strike
      }
    } else if (b.kind === 'launch') {
      // her searchlight breathes, and the tower's flashes catch the spray
      var sl = 0.55 + 0.45 * Math.sin(b.t * 3.1), sg = g.createLinearGradient(560, 195, 250, 290); sg.addColorStop(0, 'rgba(255,240,200,' + 0.45 * sl + ')'); sg.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = sg; g.beginPath(); g.moveTo(560, 195); g.lineTo(240, 215); g.lineTo(250, 380); g.closePath(); g.fill();
      var st = still ? 0.3 : Math.max(0, Math.sin(b.t * 5.4)); st = st * st * st;
      g.fillStyle = 'rgba(255,236,190,' + 0.20 * st + ')'; g.fillRect(0, 0, 960, 576);
      if (!still) for (k = 0; k < 26; k++) { var q = (b.t * (0.7 + (k % 5) * 0.13) + k * 0.37) % 1, px = 720 + Math.cos(k * 2.4) * 40 + q * (80 + k * 4), py = 300 - Math.sin(q * 3.14) * (70 + (k % 7) * 12) + (k % 3) * 8; g.fillStyle = 'rgba(235,245,250,' + 0.55 * (1 - q) + ')'; g.fillRect(px, py, 3, 3); }
    }
    g.globalCompositeOperation = 'source-over';
    if (b.kind === 'reef' && im) { g.fillStyle = '#9aa29d'; g.fillRect(742, 262, 62, 16); }       // painted-out lettering on the generated hull: no real ship's name in the game
    // rain, in front of everything
    if (!still) { g.strokeStyle = 'rgba(200,215,230,0.20)'; g.lineWidth = 1.5; g.beginPath(); for (k = 0; k < 46; k++) { var rx = (k * 131 + b.t * 520) % 1040 - 40, ry = (k * 89 + b.t * 900) % 640 - 30; g.moveTo(rx, ry); g.lineTo(rx - 9, ry + 30); } g.stroke(); }
    g.restore();
    // letterbox, caption, a thin frame
    var vg = g.createRadialGradient(fw / 2, fh / 2, fh * 0.35, fw / 2, fh / 2, fw * 0.72); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.62)'); g.fillStyle = vg; g.fillRect(0, 0, fw, fh);
    var bar = 30 * clamp(b.t / 0.5); g.fillStyle = '#020304'; g.fillRect(0, 0, fw, bar); g.fillRect(0, fh - bar - 24, fw, bar + 24);
    var ca = clamp((b.t - 0.7) / 0.6);
    g.textAlign = 'left'; g.font = '700 15px ui-monospace, Consolas, monospace'; g.fillStyle = 'rgba(255,196,96,' + ca + ')'; g.fillText(B.cap, 18, fh - 31);
    g.font = 'italic 13px Georgia, serif'; g.fillStyle = 'rgba(214,222,230,' + 0.9 * clamp((b.t - 1.2) / 0.6) + ')'; g.fillText(B.sub, 18, fh - 12);
    g.strokeStyle = 'rgba(232,190,120,0.55)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, fw - 1, fh - 1);
    g.restore();
    return true;
  }

  /* Put every vessel where the story says it is, at once (used when part two starts without the storm being played). */
  function snap(S) { targets(S); ['hal', 'ada', 'nell'].forEach(function (k) { var o = ships[k]; if (!o) return; o.x = o.tx; o.y = o.ty; o.s = o.ts; o.a = o.ta; o.tilt = o.ttilt; }); boat.x = 470; boat.y = SLIP_Y; boat.a = 0; }
  function boxes() { var out = { W: W, H: H, HOR: HOR, bars: [320, 640], rockBase: 238, rocks: [[rocks[0][0][0], rocks[0][rocks[0].length - 1][0]], [rocks[1][0][0], rocks[1][rocks[1].length - 1][0]], [reef[0][0], reef[reef.length - 1][0]]], v: {} }, k; for (k in BOX) out.v[k] = BOX[k]; return out; }
  root.Scene = { boxes: boxes, snap: snap, draw: draw, beat: beat, preload: preload, BEATS: BEATS, BEAT_LEN: BEAT_LEN, NORTH_X: NORTH_X, SOUTH_X: SOUTH_X, W: W, H: H };
})(window);
