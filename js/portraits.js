/* MARROW LIGHT - character cards. Each face is illustrated in code in a 120x140 space and
   comes through like a picture on a bad radio: clearer as the signal locks. */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;
  function ell(g, x, y, rx, ry, c) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
  function poly(g, pts, c) { g.fillStyle = c; g.beginPath(); g.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
  function line(g, pts, c, w) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); }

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
    unknown: function (g, t) {
      poly(g, [14, 140, 22, 112, 44, 100, 76, 100, 98, 112, 106, 140], '#0e151b');
      ell(g, 60, 70, 21, 25, '#0e151b');
      g.fillStyle = 'rgba(232,190,120,' + (0.5 + 0.3 * Math.sin(t * 3)) + ')'; g.font = '600 34px Georgia, serif'; g.textAlign = 'center'; g.fillText('?', 60, 82);
    }
  };
  var PLATE = { tob: ['TOBIAS', 'shore station'], ada: ['ADA QUILL', "Wren's Luck"], hal: ['CAPT. VALE', 'ferry Halcyon'], nell: ['NELL', 'a skiff'], unknown: ['UNKNOWN', 'weak signal'], none: ['NO SIGNAL', ''] };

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
      CAST[who](g, t, talking && s > 0.4);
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
    g.strokeStyle = 'rgba(232,190,120,' + (0.25 + 0.45 * s) + ')'; g.lineWidth = 1.5; g.strokeRect(0.75, 0.75, 118.5, 138.5);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  root.Portraits = { draw: draw };
})(window);
