/* MARROW LIGHT - character cards. Each face is illustrated in code in a 120x140 space and
   comes through like a picture on a bad radio: clearer as the signal locks. */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;
  function ell(g, x, y, rx, ry, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
  function poly(g, pts, c) { g.fillStyle = c; g.beginPath(); g.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
  function line(g, pts, c, w) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); }

  /* Painted portraits and vignettes (art/*.jpg). If a file is missing or still loading, the coded drawing is used. */
  var ART = {};
  function art(key) {
    if (ART[key] === undefined) {
      ART[key] = null;
      if (typeof Image !== 'undefined') { var im = new Image(); im.onload = function () { ART[key] = im; }; im.onerror = function () { ART[key] = false; }; im.src = 'art/' + key + '.jpg'; }
    }
    return ART[key];
  }
  function cover(g, im, w, h, zoom, ox, oy) {
    var k = Math.max(w / im.width, h / im.height) * (zoom || 1), dw = im.width * k, dh = im.height * k;
    g.drawImage(im, (w - dw) / 2 + (ox || 0), (h - dh) / 2 + (oy || 0), dw, dh);
  }
  function paintPortrait(g, who, t, talk) {
    var im = art('p_' + who); if (!im) return false;
    cover(g, im, 120, 140, 1.02 + (talk ? 0.012 * Math.abs(Math.sin(t * 6)) : 0), 0, 0);
    if (talk) { var gl = g.createLinearGradient(0, 90, 0, 140); gl.addColorStop(0, 'rgba(255,214,130,0)'); gl.addColorStop(1, 'rgba(255,214,130,' + (0.10 + 0.10 * Math.abs(Math.sin(t * 6))) + ')'); g.fillStyle = gl; g.fillRect(0, 90, 120, 50); }
    return true;
  }
  function paintScene(g, who, t) {
    var im = art('v_' + who); if (!im) return false;
    cover(g, im, 200, 120, 1.10, Math.sin(t * 0.13) * 7, Math.cos(t * 0.11) * 3);      // a slow drift, so the picture breathes
    return true;
  }
  function face(g, o, t, talk) {
    // shared: neck, head, shadow side, eyes, brows, nose, mouth
    ell(g, 60, 96, 11, 12, o.skinDark);
    ell(g, 60, 70 + o.dy, 21 * o.w, 25 * o.h, o.skin);
    g.save(); g.beginPath(); g.ellipse(60, 70 + o.dy, 21 * o.w, 25 * o.h, 0, 0, TAU); g.clip();
    ell(g, 74, 74 + o.dy, 16, 30, o.skinDark);                              // shaded side
    if (o.glow) { var gl = g.createRadialGradient(40, 96, 2, 40, 96, 46); gl.addColorStop(0, 'rgba(255,226,150,0.55)'); gl.addColorStop(1, 'rgba(255,226,150,0)'); g.fillStyle = gl; g.fillRect(0, 0, 120, 140); }
    g.restore();
    var blink = (Math.sin(t * 0.9 + o.seed) > 0.985) ? 0.15 : 1, ey = 66 + o.dy, ex = 8.5 * o.w, er = o.eye;
    ell(g, 60 - ex, ey, er * 1.25, er * blink, '#f4efe4'); ell(g, 60 + ex, ey, er * 1.25, er * blink, '#e6dfd2');
    ell(g, 60 - ex + o.look, ey, er * 0.7, er * 0.85 * blink, o.iris); ell(g, 60 + ex + o.look, ey, er * 0.7, er * 0.85 * blink, o.iris);
    line(g, [60 - ex - 5, ey - 6 - o.brow, 60 - ex + 5, ey - 7 + o.brow * 0.6], o.browCol, o.browW);
    line(g, [60 + ex - 5, ey - 7 + o.brow * 0.6, 60 + ex + 5, ey - 6 - o.brow], o.browCol, o.browW);
    line(g, [61, ey + 3, 63.5, ey + 12, 59.5, ey + 13], o.skinDark, 1.4);
    var open = talk ? 1.2 + 3.2 * Math.abs(Math.sin(t * 11 + o.seed) * Math.sin(t * 4.3)) : 0.5;
    ell(g, 60, ey + 21 + o.mouthY, 5.2 * o.w, open, '#3a1c1c');
    if (!talk) line(g, [55, ey + 21 + o.mouthY, 65, ey + 21 + o.mouthY + o.frown], '#3a1c1c', 1.3);
  }

  var CAST = {
    tob: function (g, t, talk) {                         // Tobias: old keeper, knit cap, white beard
      poly(g, [14, 140, 22, 112, 44, 100, 76, 100, 98, 112, 106, 140], '#2c3c4a');
      poly(g, [44, 100, 60, 112, 76, 100, 72, 122, 48, 122], '#3d5263');     // roll-neck jumper
      face(g, { skin: '#c99878', skinDark: '#9a6f56', w: 1, h: 1, dy: 0, eye: 2.4, iris: '#3a4a52', look: 0.4, brow: 1.5, browCol: '#e8e4dc', browW: 3, mouthY: 2, frown: 0.6, seed: 1 }, t, talk);
      g.fillStyle = '#e9e6de'; g.beginPath(); g.moveTo(40, 80); g.quadraticCurveTo(42, 112, 60, 116); g.quadraticCurveTo(78, 112, 80, 80); g.quadraticCurveTo(70, 92, 60, 90); g.quadraticCurveTo(50, 92, 40, 80); g.fill();
      ell(g, 60, 89 + (talk ? 1 + 2 * Math.abs(Math.sin(t * 11 + 1) * Math.sin(t * 4.3)) : 0), 5, talk ? 2.4 : 1, '#3a1c1c');
      line(g, [49, 86, 60, 83, 71, 86], '#d6d2c8', 3.2);                     // moustache
      g.fillStyle = '#23405a'; g.beginPath(); g.moveTo(37, 55); g.quadraticCurveTo(38, 24, 60, 24); g.quadraticCurveTo(82, 24, 83, 55); g.quadraticCurveTo(60, 46, 37, 55); g.fill();
      poly(g, [36, 50, 84, 50, 85, 58, 35, 58], '#2f5676'); ell(g, 60, 23, 5, 4, '#2f5676');
    },
    ada: function (g, t, talk) {                         // Ada: skipper in a yellow sou'wester
      poly(g, [10, 140, 20, 110, 44, 99, 76, 99, 100, 110, 110, 140], '#d9a521');
      poly(g, [44, 99, 60, 116, 76, 99, 70, 104, 60, 122, 50, 104], '#a87c12');
      line(g, [60, 118, 60, 140], '#8a650e', 1.6);
      poly(g, [34, 66, 30, 96, 42, 92, 40, 66], '#3a2a20'); poly(g, [86, 66, 90, 96, 78, 92, 80, 66], '#2c2018'); // wet hair
      face(g, { skin: '#d7a583', skinDark: '#a97a5d', w: 0.95, h: 0.98, dy: 1, eye: 2.5, iris: '#4a3626', look: -0.3, brow: 2.2, browCol: '#3a2a20', browW: 2.2, mouthY: 0, frown: -0.4, seed: 2 }, t, talk);
      for (var i = 0; i < 5; i++) ell(g, 50 + i * 4.6 + (i % 2), 76 + (i % 2) * 2, 0.8, 0.8, 'rgba(150,96,70,0.6)');   // freckles
      g.fillStyle = '#e3b02a'; g.beginPath(); g.moveTo(24, 62); g.quadraticCurveTo(30, 26, 60, 25); g.quadraticCurveTo(90, 26, 100, 66); g.quadraticCurveTo(84, 54, 60, 53); g.quadraticCurveTo(38, 54, 24, 62); g.fill();
      g.fillStyle = '#b98b17'; g.beginPath(); g.moveTo(24, 62); g.quadraticCurveTo(38, 54, 60, 53); g.quadraticCurveTo(84, 54, 100, 66); g.quadraticCurveTo(84, 60, 60, 59); g.quadraticCurveTo(40, 59, 24, 62); g.fill();
      for (i = 0; i < 4; i++) line(g, [30 + i * 22, 20 + (i % 2) * 6 + ((t * 40 + i * 9) % 14), 28 + i * 22, 26 + (i % 2) * 6 + ((t * 40 + i * 9) % 14)], 'rgba(200,225,240,0.5)', 1);
    },
    hal: function (g, t, talk) {                         // Captain Vale: peaked cap, braid, a moustache with opinions
      poly(g, [8, 140, 18, 110, 44, 100, 76, 100, 102, 110, 112, 140], '#141d2e');
      poly(g, [44, 100, 60, 120, 76, 100, 68, 100, 60, 110, 52, 100], '#e9e6de'); poly(g, [57, 108, 63, 108, 62, 128, 58, 128], '#0c1220');
      poly(g, [16, 112, 34, 105, 36, 111, 18, 118], '#c9a23a'); poly(g, [104, 112, 86, 105, 84, 111, 102, 118], '#a8842a');
      ell(g, 48, 126, 2, 2, '#c9a23a'); ell(g, 72, 126, 2, 2, '#c9a23a');
      face(g, { skin: '#8e5f44', skinDark: '#6b4430', w: 1.02, h: 1.02, dy: 2, eye: 2.2, iris: '#1e1611', look: 0, brow: 3.2, browCol: '#2a2420', browW: 3.2, mouthY: 2, frown: 1.2, seed: 3 }, t, talk);
      g.fillStyle = '#9a9a98'; g.beginPath(); g.moveTo(47, 88); g.quadraticCurveTo(60, 82, 73, 88); g.quadraticCurveTo(66, 92, 60, 89); g.quadraticCurveTo(54, 92, 47, 88); g.fill();
      poly(g, [36, 64, 40, 80, 43, 64], '#55504a'); poly(g, [84, 64, 80, 80, 77, 64], '#45403a');                    // sideburns
      g.fillStyle = '#f1eee6'; g.beginPath(); g.moveTo(28, 50); g.quadraticCurveTo(34, 24, 60, 24); g.quadraticCurveTo(86, 24, 92, 50); g.quadraticCurveTo(60, 42, 28, 50); g.fill();
      poly(g, [32, 48, 88, 48, 88, 57, 32, 57], '#0c1220'); line(g, [33, 52.5, 87, 52.5], '#c9a23a', 1.4);
      g.fillStyle = '#0c1220'; g.beginPath(); g.moveTo(32, 57); g.quadraticCurveTo(60, 70, 88, 57); g.quadraticCurveTo(60, 60, 32, 57); g.fill();
      ell(g, 60, 40, 5, 6, '#c9a23a'); ell(g, 60, 40, 2.4, 3, '#0c1220');
    },
    nell: function (g, t, talk) {                        // Nell: bobble hat, plaits, a lifejacket two sizes too big
      poly(g, [16, 140, 24, 114, 44, 104, 76, 104, 96, 114, 104, 140], '#d2552b');
      poly(g, [44, 104, 60, 118, 76, 104, 72, 100, 60, 106, 48, 100], '#f08a3c'); line(g, [60, 118, 60, 140], '#8a2f14', 2);
      poly(g, [30, 116, 38, 112, 38, 140, 30, 140], '#e9e2c9'); poly(g, [82, 112, 90, 116, 90, 140, 82, 140], '#cfc8af');
      line(g, [36, 74, 30, 92, 34, 108], '#6b3f22', 5); line(g, [84, 74, 90, 92, 86, 108], '#56331b', 5); ell(g, 33, 108, 3, 3, '#c9302c'); ell(g, 87, 108, 3, 3, '#c9302c');
      face(g, { skin: '#e2b494', skinDark: '#b98a6c', w: 0.9, h: 0.88, dy: 6, eye: 3.3, iris: '#3b5a3a', look: 0.5, brow: -1.4, browCol: '#6b3f22', browW: 1.8, mouthY: -2, frown: 0.3, seed: 4, glow: true }, t, talk);
      ell(g, 47, 86, 4, 2.4, 'rgba(214,110,96,0.4)'); ell(g, 73, 86, 4, 2.4, 'rgba(214,110,96,0.35)');
      g.fillStyle = '#b3262a'; g.beginPath(); g.moveTo(37, 66); g.quadraticCurveTo(38, 34, 60, 34); g.quadraticCurveTo(82, 34, 83, 66); g.quadraticCurveTo(60, 56, 37, 66); g.fill();
      poly(g, [36, 60, 84, 60, 85, 69, 35, 69], '#e9e2c9'); for (var i = 0; i < 8; i++) line(g, [39 + i * 6, 61, 39 + i * 6, 68], '#c9c2a9', 1);
      ell(g, 60, 30, 7, 7, '#e9e2c9');
      var tw = 0.6 + 0.4 * Math.sin(t * 7); var h = g.createRadialGradient(22, 124, 0, 22, 124, 26); h.addColorStop(0, 'rgba(255,236,170,' + 0.9 * tw + ')'); h.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = h; g.fillRect(0, 96, 52, 44); poly(g, [18, 122, 26, 122, 27, 136, 17, 136], '#2a2a2e');
    },
    life: function (g, t, talk) {                        // Coxswain Oduya: thirty years of this, and a helmet that has seen all of them
      poly(g, [8, 140, 18, 110, 44, 99, 76, 99, 102, 110, 112, 140], '#e2671f');
      poly(g, [44, 99, 60, 114, 76, 99, 72, 96, 60, 104, 48, 96], '#b84e12'); poly(g, [26, 112, 38, 108, 38, 140, 26, 140], '#f2e9c8'); poly(g, [82, 108, 94, 112, 94, 140, 82, 140], '#d8cfae');
      face(g, { skin: '#6f4a35', skinDark: '#4f3324', w: 0.98, h: 1.0, dy: 2, eye: 2.3, iris: '#1c130d', look: -0.2, brow: 0.4, browCol: '#1c130d', browW: 2.4, mouthY: 1, frown: 0.2, seed: 5 }, t, talk);
      g.fillStyle = '#f1eee6'; g.beginPath(); g.moveTo(33, 66); g.quadraticCurveTo(32, 26, 60, 25); g.quadraticCurveTo(88, 26, 87, 66); g.quadraticCurveTo(84, 52, 60, 50); g.quadraticCurveTo(36, 52, 33, 66); g.fill();
      poly(g, [34, 50, 86, 50, 87, 55, 33, 55], '#e2671f'); line(g, [36, 62, 40, 90, 52, 98], '#2a2a2e', 2.2); line(g, [84, 62, 80, 90, 68, 98], '#2a2a2e', 2.2);
      ell(g, 60, 33, 4, 3, '#e2671f'); for (var i = 0; i < 4; i++) line(g, [22 + i * 26, 10 + ((t * 46 + i * 11) % 18), 19 + i * 26, 18 + ((t * 46 + i * 11) % 18)], 'rgba(200,225,240,0.55)', 1);
    },
    unknown: function (g, t) {
      poly(g, [14, 140, 22, 112, 44, 100, 76, 100, 98, 112, 106, 140], '#0e151b');
      ell(g, 60, 70, 21, 25, '#0e151b');
      g.fillStyle = 'rgba(232,190,120,' + (0.5 + 0.3 * Math.sin(t * 3)) + ')'; g.font = '600 34px Georgia, serif'; g.textAlign = 'center'; g.fillText('?', 60, 82);
    }
  };
  var PLATE = { tob: ['TOBIAS', 'shore station'], life: ['COX. ODUYA', 'the lifeboat'], ada: ['ADA QUILL', "Wren's Luck"], hal: ['CAPT. VALE', 'ferry Halcyon'], nell: ['NELL', 'a skiff'], unknown: ['UNKNOWN', 'weak signal'], none: ['NO SIGNAL', ''] };

  /* who: 'tob' | 'ada' | 'hal' | 'nell' | 'unknown' | null.  signal 0..1.  The canvas can be any size. */
  function draw(g, cw, ch, who, t, talking, signal) {
    var k = Math.min(cw / 120, ch / 140);
    g.setTransform(k, 0, 0, k, (cw - 120 * k) / 2, 0);
    var bg = g.createLinearGradient(0, 0, 0, 140); bg.addColorStop(0, '#12202b'); bg.addColorStop(1, '#070d12');
    g.fillStyle = bg; g.fillRect(0, 0, 120, 140);
    var s = who ? Math.max(0, Math.min(1, signal)) : 0;
    if (who && CAST[who]) {
      g.save(); g.globalAlpha = 0.25 + 0.75 * s;
      if (s < 0.95) g.translate(Math.sin(t * 37) * (1 - s) * 3, 0);
      var sway = { tob: 0.5, ada: 1.6, hal: 0.35, nell: 2.2, unknown: 0 }[who] || 0;   // how much their world is moving
      g.translate(60, 140); g.rotate(Math.sin(t * 1.3 + sway) * 0.012 * sway); g.translate(-60, -140 + Math.sin(t * 1.9) * 0.9 + (talking ? Math.sin(t * 11) * 0.5 : 0));
      if (!paintPortrait(g, who, t, talking && s > 0.4)) CAST[who](g, t, talking && s > 0.4);
      g.restore();
    } else {
      g.fillStyle = 'rgba(125,255,184,0.25)'; g.font = '600 9px ui-monospace, Consolas, monospace'; g.textAlign = 'center'; g.fillText('TURN THE DIAL', 60, 72);
    }
    // radio snow and scan lines, heavier when the signal is poor
    var n = Math.floor(90 * (1 - s) + 6);
    for (var i = 0; i < n; i++) { g.fillStyle = 'rgba(200,230,220,' + (0.10 + 0.35 * Math.random() * (1 - s * 0.8)) + ')'; g.fillRect(Math.random() * 120, Math.random() * 140, 1 + Math.random() * 7, 1); }
    g.fillStyle = 'rgba(0,0,0,0.16)'; for (i = 0; i < 140; i += 3) g.fillRect(0, i, 120, 1);
    var bar = (t * 26) % 190 - 30; g.fillStyle = 'rgba(180,255,220,' + (0.05 + 0.08 * (1 - s)) + ')'; g.fillRect(0, bar, 120, 16);
    // name plate
    var p = PLATE[who || 'none'];
    g.fillStyle = 'rgba(5,8,11,0.82)'; g.fillRect(0, 118, 120, 22);
    g.fillStyle = 'rgba(232,190,120,' + (0.45 + 0.55 * s) + ')'; g.font = '600 9.5px ui-monospace, Consolas, monospace'; g.textAlign = 'center'; g.fillText(p[0], 60, 128);
    g.fillStyle = 'rgba(160,176,186,' + (0.4 + 0.5 * s) + ')'; g.font = 'italic 8.5px Georgia, serif'; g.fillText(p[1], 60, 137);
    var pulse = talking && s > 0.4 ? 0.3 + 0.3 * Math.abs(Math.sin(t * 6)) : 0;
    g.strokeStyle = 'rgba(' + (232 + 23 * pulse | 0) + ',' + (190 + 40 * pulse | 0) + ',' + (120 + 60 * pulse | 0) + ',' + Math.min(1, 0.25 + 0.45 * s + pulse) + ')'; g.lineWidth = 1.5 + pulse * 2; g.strokeRect(0.75, 0.75, 118.5, 138.5);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // ---------- station panels: a glimpse of where each voice is coming from (200 x 120) ----------
  function rainIn(g, t, n, x0, y0, w, h, a) { g.strokeStyle = 'rgba(190,215,235,' + a + ')'; g.lineWidth = 0.8; g.beginPath(); for (var i = 0; i < n; i++) { var x = x0 + ((i * 37.7 + t * 90) % w), y = y0 + ((i * 53.3 + t * 260) % h); g.moveTo(x, y); g.lineTo(x - 2, y + 7); } g.stroke(); }
  var PANEL = {
    tob: function (g, t) {                               // the shore station: a lamp, a telephone set, a crutch
      var w = g.createLinearGradient(0, 0, 0, 120); w.addColorStop(0, '#1d1712'); w.addColorStop(1, '#0c0a08'); g.fillStyle = w; g.fillRect(0, 0, 200, 120);
      g.fillStyle = '#0a1620'; g.fillRect(118, 14, 66, 50); rainIn(g, t, 16, 118, 14, 66, 50, 0.35);
      g.strokeStyle = '#3a2c1c'; g.lineWidth = 3; g.strokeRect(118, 14, 66, 50); g.beginPath(); g.moveTo(151, 14); g.lineTo(151, 64); g.stroke();
      var fl = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 2.3), cone = g.createRadialGradient(52, 44, 2, 52, 60, 80); cone.addColorStop(0, 'rgba(255,206,130,' + 0.75 * fl + ')'); cone.addColorStop(1, 'rgba(255,206,130,0)'); g.fillStyle = cone; g.fillRect(0, 0, 200, 120);
      poly(g, [38, 40, 66, 40, 60, 26, 44, 26], '#b5732c'); g.fillStyle = '#2a2018'; g.fillRect(51, 40, 2.4, 38);
      g.fillStyle = '#231a12'; g.fillRect(0, 78, 200, 42); g.fillStyle = 'rgba(255,206,130,0.25)'; g.fillRect(0, 78, 200, 1);
      g.fillStyle = '#0d0d0f'; g.fillRect(84, 62, 34, 16); ell(g, 101, 60, 15, 4, '#0d0d0f'); ell(g, 101, 70, 5, 5, '#3a3a40');     // telephone set
      line(g, [168, 118, 176, 70, 170, 66, 182, 66], '#5a4630', 3);                                                              // the crutch
      line(g, [20, 78, 20, 96, 60, 96], 'rgba(232,190,120,0.35)', 1); g.fillStyle = 'rgba(240,232,214,0.8)'; g.fillRect(126, 84, 34, 22); line(g, [130, 90, 156, 90, 130, 95, 152, 95, 130, 100, 148, 100], '#3a3028', 0.8);
    },
    ada: function (g, t, S) {                            // the wheelhouse of a boat that is losing
      var tilt = Math.sin(t * 1.2) * 0.09 + 0.05; g.fillStyle = '#0b1318'; g.fillRect(0, 0, 200, 120);
      g.save(); g.translate(100, 60); g.rotate(tilt); g.fillStyle = '#0d2230'; g.fillRect(-140, -6 + Math.sin(t * 0.9) * 5, 280, 120);
      g.strokeStyle = 'rgba(210,230,238,0.5)'; g.lineWidth = 1.2; g.beginPath(); for (var x = -130; x < 130; x += 6) g.lineTo(x, -6 + Math.sin(t * 0.9) * 5 + Math.sin(x * 0.09 + t * 3) * 2.4); g.stroke(); g.restore();
      rainIn(g, t, 22, 0, 0, 200, 70, 0.4);
      g.fillStyle = '#131a1e'; g.fillRect(0, 0, 200, 12); g.fillRect(0, 0, 12, 120); g.fillRect(188, 0, 12, 120); g.fillRect(96, 0, 7, 78);   // window frames
      g.fillStyle = '#1b2327'; g.fillRect(0, 74, 200, 46);
      g.save(); g.translate(64, 86); g.rotate(Math.sin(t * 1.6) * 0.5); g.strokeStyle = '#8a5a2a'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.stroke(); for (var k = 0; k < 6; k++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -22); g.stroke(); } g.restore();
      var lx = 150 + Math.sin(t * 1.2) * 9; line(g, [150, 12, lx, 34], '#3a3a3a', 1); var lg = g.createRadialGradient(lx, 38, 1, lx, 38, 38); lg.addColorStop(0, 'rgba(255,214,130,0.85)'); lg.addColorStop(1, 'rgba(255,214,130,0)'); g.fillStyle = lg; g.fillRect(100, 0, 100, 90); ell(g, lx, 38, 4, 5, '#ffe6aa');
      var lvl = 106 - (S && S.ada.route === 'north' ? 12 : 0) + Math.sin(t * 1.5) * 2; g.fillStyle = 'rgba(30,70,86,0.82)'; g.beginPath(); g.moveTo(0, 120); g.lineTo(0, lvl); for (x = 0; x <= 200; x += 10) g.lineTo(x, lvl + Math.sin(x * 0.07 + t * 2.4) * 2.5 + (x - 100) * tilt * 0.2); g.lineTo(200, 120); g.fill();   // water in the boat
    },
    hal: function (g, t, S) {                            // the ferry's bridge: brass, glass, and a compass that has lost north
      g.fillStyle = '#0c1118'; g.fillRect(0, 0, 200, 120);
      for (var i = 0; i < 5; i++) { g.fillStyle = '#0a1a26'; g.fillRect(8 + i * 38, 10, 32, 34); } rainIn(g, t, 20, 8, 10, 186, 34, 0.35);
      if (Math.sin(t * 0.7) > 0.97) { g.fillStyle = 'rgba(200,220,255,0.5)'; g.fillRect(8, 10, 186, 34); }
      g.fillStyle = '#151c26'; g.fillRect(0, 48, 200, 72); g.fillStyle = 'rgba(201,162,58,0.5)'; g.fillRect(0, 48, 200, 1.2);
      var cx = 100, cy = 82; ell(g, cx, cy, 30, 30, '#2a2110'); ell(g, cx, cy, 26, 26, '#e9e2c9'); g.strokeStyle = '#c9a23a'; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, 28, 0, TAU); g.stroke();
      for (i = 0; i < 16; i++) { var a = i * TAU / 16; line(g, [cx + Math.cos(a) * 21, cy + Math.sin(a) * 21, cx + Math.cos(a) * (i % 4 ? 24 : 25.5), cy + Math.sin(a) * (i % 4 ? 24 : 25.5)], '#3a3028', i % 4 ? 0.7 : 1.4); }
      var spin = (S && S.hal.done === 'home') ? -1.57 + Math.sin(t * 2) * 0.05 : t * 2.6 + Math.sin(t * 0.9) * 2.5;      // the needle hunts until she is home
      g.save(); g.translate(cx, cy); g.rotate(spin); poly(g, [0, -3, 20, 0, 0, 3], '#b3262a'); poly(g, [0, -3, -20, 0, 0, 3], '#1c2430'); g.restore(); ell(g, cx, cy, 2.4, 2.4, '#c9a23a');
      g.fillStyle = '#c9a23a'; g.fillRect(30, 66, 5, 40); ell(g, 32.5, 64, 9, 9, '#2a2110'); g.strokeStyle = '#c9a23a'; g.lineWidth = 1.5; g.beginPath(); g.arc(32.5, 64, 9, 0, TAU); g.stroke(); line(g, [32.5, 64, 32.5 + Math.cos(-1.1) * 13, 64 + Math.sin(-1.1) * 13], '#c9a23a', 2.5);   // engine telegraph
      for (i = 0; i < 3; i++) { g.fillStyle = 'rgba(255,214,130,' + (0.5 + 0.4 * Math.sin(t * 3 + i * 2)) + ')'; g.fillRect(152 + i * 12, 70, 7, 5); g.fillStyle = 'rgba(125,255,184,0.6)'; g.fillRect(152 + i * 12, 82, 7, 5); }
    },
    nell: function (g, t) {                              // a skiff, a torch, rocks louder than they are visible
      var s = g.createLinearGradient(0, 0, 0, 120); s.addColorStop(0, '#050a12'); s.addColorStop(1, '#0a1a26'); g.fillStyle = s; g.fillRect(0, 0, 200, 120);
      poly(g, [0, 78, 14, 30, 30, 62, 44, 18, 66, 78], '#020406'); poly(g, [140, 78, 156, 34, 170, 58, 186, 22, 200, 50, 200, 78], '#020406');
      var sw = Math.sin(t * 1.4) * 5; g.fillStyle = '#0c2433'; g.beginPath(); g.moveTo(0, 120); g.lineTo(0, 76 + sw); for (var x = 0; x <= 200; x += 8) g.lineTo(x, 76 + Math.sin(x * 0.06 + t * 1.8) * 4 + sw * Math.cos(x * 0.02)); g.lineTo(200, 120); g.fill();
      for (var k = 0; k < 5; k++) { var ph = (t * 0.5 + k * 0.23) % 1; g.fillStyle = 'rgba(220,235,242,' + (0.5 - ph * 0.5) + ')'; ell(g, 30 + k * 6 - ph * 8, 74 - ph * 22, 1.6, 1.6, g.fillStyle); ell(g, 164 + k * 5 + ph * 8, 72 - ph * 26, 1.6, 1.6, g.fillStyle); }
      g.save(); g.translate(100, 86 + sw * 0.8); g.rotate(Math.sin(t * 1.4 + 0.8) * 0.13);
      poly(g, [-34, -4, 34, -8, 26, 8, -26, 8], '#5a4026'); line(g, [-34, -4, 34, -8], '#8a6a44', 1.6);
      poly(g, [-5, -6, 5, -6, 4, -20, -4, -20], '#d2552b'); ell(g, 0, -25, 5, 5.5, '#e2b494'); poly(g, [-6, -27, 6, -27, 5, -33, -5, -33], '#b3262a'); ell(g, 0, -34, 2.2, 2.2, '#e9e2c9');
      var ang = -0.6 + Math.sin(t * 5) * 0.5; line(g, [4, -15, 4 + Math.cos(ang) * 10, -15 + Math.sin(ang) * 10], '#e2b494', 2);
      var tx = 4 + Math.cos(ang) * 12, ty = -15 + Math.sin(ang) * 12, beam = g.createRadialGradient(tx, ty, 0, tx, ty, 46); beam.addColorStop(0, 'rgba(255,236,170,0.9)'); beam.addColorStop(1, 'rgba(255,236,170,0)'); g.fillStyle = beam; g.beginPath(); g.moveTo(tx, ty); g.arc(tx, ty, 46, ang - 0.35, ang + 0.35); g.closePath(); g.fill(); ell(g, tx, ty, 2, 2, '#fff6d8');
      line(g, [-20, 2, -44, 12], '#8a6a44', 2);            // the one oar she has left
      g.restore(); rainIn(g, t, 26, 0, 0, 200, 120, 0.3);
    }
  };
  PANEL.life = function (g, t) {                         // the lifeboat, bows-on through a sea, searchlight working
    var sk = g.createLinearGradient(0, 0, 0, 120); sk.addColorStop(0, '#04080f'); sk.addColorStop(1, '#0b1c29'); g.fillStyle = sk; g.fillRect(0, 0, 200, 120);
    var hv = Math.sin(t * 1.3) * 7;
    g.save(); g.translate(100, 70 + hv); g.rotate(Math.sin(t * 1.3 + 0.9) * 0.1);
    var a = -2.3 + Math.sin(t * 0.7) * 0.5, bm = g.createRadialGradient(0, -30, 0, 0, -30, 110); bm.addColorStop(0, 'rgba(255,240,200,0.75)'); bm.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = bm; g.beginPath(); g.moveTo(0, -30); g.arc(0, -30, 110, a - 0.13, a + 0.13); g.closePath(); g.fill();
    poly(g, [-30, -6, 30, -6, 20, 16, -20, 16], '#1f3d8a'); poly(g, [-30, -6, 30, -6, 27, 0, -27, 0], '#e2671f'); poly(g, [-16, -6, 16, -6, 12, -24, -12, -24], '#e9e2c9'); g.fillStyle = '#0c1220'; g.fillRect(-9, -20, 18, 7);
    line(g, [0, -24, 0, -38], '#c9c2a9', 1.6); ell(g, 0, -30, 2.6, 2.6, '#fff6d8'); ell(g, -14, -8, 1.6, 1.6, '#ff5a4a'); ell(g, 14, -8, 1.6, 1.6, '#7dffb8');
    g.restore();
    g.fillStyle = '#0d2534'; g.beginPath(); g.moveTo(0, 120); g.lineTo(0, 84); for (var x = 0; x <= 200; x += 8) g.lineTo(x, 84 + Math.sin(x * 0.05 + t * 2) * 6 + Math.sin(x * 0.13 + t * 3.1) * 2); g.lineTo(200, 120); g.fill();
    for (var k = 0; k < 9; k++) { var ph = (t * 0.9 + k * 0.13) % 1; g.fillStyle = 'rgba(225,240,246,' + (0.6 - ph * 0.6) + ')'; ell(g, 100 + (k % 2 ? 1 : -1) * (14 + ph * 46), 84 + hv * 0.4 - Math.sin(ph * 3.14) * 22, 2, 2, g.fillStyle); }
    rainIn(g, t, 26, 0, 0, 200, 120, 0.32);
  };
  function panel(g, cw, ch, who, t, signal, S) {
    var k = Math.min(cw / 200, ch / 120);
    g.setTransform(k, 0, 0, k, 0, 0);
    var s = who && PANEL[who] ? Math.max(0, Math.min(1, signal)) : 0;
    g.fillStyle = '#070d12'; g.fillRect(0, 0, 200, 120);
    if (s > 0) { g.save(); g.globalAlpha = 0.2 + 0.8 * s; if (s < 0.95) g.translate(Math.sin(t * 31) * (1 - s) * 4, 0); if (!paintScene(g, who, t)) PANEL[who](g, t, S); else rainIn(g, t, 18, 0, 0, 200, 120, 0.22); g.restore(); }
    else { g.fillStyle = 'rgba(125,255,184,0.22)'; g.font = '600 9px ui-monospace, Consolas, monospace'; g.textAlign = 'center'; g.fillText(who === 'unknown' ? 'CARRIER TOO WEAK FOR A PICTURE' : 'NO CARRIER', 100, 62); }
    var n = Math.floor(120 * (1 - s) + 8);
    for (var i = 0; i < n; i++) { g.fillStyle = 'rgba(200,230,220,' + (0.08 + 0.3 * Math.random() * (1 - s * 0.8)) + ')'; g.fillRect(Math.random() * 200, Math.random() * 120, 1 + Math.random() * 9, 1); }
    g.fillStyle = 'rgba(0,0,0,0.14)'; for (i = 0; i < 120; i += 3) g.fillRect(0, i, 200, 1);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  ['tob', 'ada', 'hal', 'nell', 'life'].forEach(function (k) { art('p_' + k); art('v_' + k); });     // start loading straight away
  root.Portraits = { draw: draw, panel: panel };
})(window);
