/* MARROW LIGHT - the view from the lantern room. All art is drawn procedurally. */
(function (root) {
  'use strict';
  var W = 960, H = 400, HOR = 168;
  var NORTH_X = 215, SOUTH_X = 742;
  var rain = [], ships = {}, rocks = [], stars = [];
  var i;
  for (i = 0; i < 140; i++) rain.push({ x: Math.random() * W, y: Math.random() * H, l: 8 + Math.random() * 14, v: 520 + Math.random() * 380 });
  for (i = 0; i < 60; i++) stars.push({ x: Math.random() * W, y: Math.random() * HOR * 0.9, a: Math.random() });

  // South Gap: two jagged clusters with open water between them
  function cluster(x0, x1, seed) {
    var pts = [], x = x0, s = seed;
    function r() { s = (s * 9301 + 49297) % 233280; return s / 233280; }
    pts.push([x0 - 10, 236]);
    while (x < x1) { pts.push([x, 232 - (18 + r() * 46) * (0.5 + 0.5 * Math.sin((x - x0) / (x1 - x0) * Math.PI))]); x += 9 + r() * 16; pts.push([x, 226 - r() * 10]); x += 5 + r() * 9; }
    pts.push([x1 + 12, 238]);
    return pts;
  }
  rocks.push(cluster(610, 712, 7)); rocks.push(cluster(772, 915, 31));

  function ship(k, x, y, s) { ships[k] = { x: x, y: y, s: s, a: 0, tx: x, ty: y, ts: s, ta: 1, tilt: 0, ttilt: 0 }; }
  ship('hal', 250, HOR + 6, 0.5); ship('ada', 850, HOR + 12, 0.55); ship('nell', SOUTH_X, 229, 1);

  function targets(S) {
    var h = ships.hal, a = ships.ada, n = ships.nell, f = S.final;
    // Halcyon
    var hd = S.hal.done || (f && f.hal);
    h.ttilt = 0; h.ta = 1;
    if (hd === 'home') { h.tx = 420; h.ty = 420; h.ts = 2.4; h.ta = 0; }
    else if (hd === 'aground') { h.tx = 96; h.ty = 214; h.ts = 0.95; h.ttilt = -0.22; }
    else if (hd === 'dawn') { h.tx = 300; h.ty = HOR + 4; h.ts = 0.42; }
    else if (S.hal.mode === 'approach' || S.hal.mode === 'blind') {
      var p = Math.max(0, Math.min(1, 1 - (S.hal.arrive - S.tick) / 2));
      h.tx = 245 - 20 * p; h.ty = HOR + 12 + 60 * p; h.ts = 0.6 + 0.5 * p;
    } else { h.tx = 250; h.ty = HOR + 6; h.ts = 0.5; }
    // Wren's Luck
    var ad = S.ada.done || (f && f.ada);
    a.ta = 1; a.ttilt = 0;
    if (ad === 'home') { a.tx = 600; a.ty = 420; a.ts = 2.0; a.ta = 0; }
    else if (ad === 'ferry' || ad === 'lost') { a.ta = 0; a.ttilt = 0.5; a.ty = a.y + 0.2; }
    else if (S.ada.route === 'south') {
      var atGap = S.tick >= S.readyTick.ada;
      a.tx = atGap ? SOUTH_X + 18 : 800; a.ty = atGap ? 212 : 196; a.ts = atGap ? 0.8 : 0.66;
      if (S.ada.rescue) { a.tx = SOUTH_X + 6; a.ty = 224; a.ts = 0.9; }
    } else if (S.ada.route === 'north') { a.tx = 430; a.ty = HOR + 14; a.ts = 0.6; a.ttilt = 0.06; }
    else { a.tx = 850; a.ty = HOR + 12; a.ts = 0.55; }
    // Nell: a glint among the rocks. Faint until she has been heard.
    var nd = S.nell.done || (f && f.nell);
    n.ta = nd ? 0 : (S.nell.found ? 1 : 0.35);
    if (nd === 'beach' || nd === 'drift') { n.tx = 700; n.ty = 380; }
  }

  function ease(o, dt) {
    var k = 1 - Math.exp(-dt * 0.55);
    o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; o.s += (o.ts - o.s) * k;
    o.a += (o.ta - o.a) * (1 - Math.exp(-dt * 0.9)); o.tilt += (o.ttilt - o.tilt) * k;
  }

  function drawHull(g, o, kind, t, lit) {
    if (o.a < 0.01) return;
    g.save();
    g.translate(o.x, o.y + Math.sin(t * 1.3 + o.x) * 2.2 * o.s);
    g.rotate(o.tilt + Math.sin(t * 0.9 + o.x * 0.1) * 0.035); g.scale(o.s, o.s); g.globalAlpha = o.a;
    var c = Math.floor(14 + 40 * lit);
    g.fillStyle = 'rgb(' + c + ',' + (c + 6) + ',' + (c + 12) + ')';
    if (kind === 'hal') {
      g.beginPath(); g.moveTo(-58, 0); g.lineTo(-50, 12); g.lineTo(50, 12); g.lineTo(62, -2); g.lineTo(-58, -2); g.fill();
      g.fillRect(-40, -16, 78, 14); g.fillRect(-26, -26, 46, 10); g.fillRect(2, -38, 10, 14);
      for (var j = 0; j < 9; j++) { g.fillStyle = 'rgba(255,214,130,' + (0.75 + 0.25 * Math.sin(t * 3 + j)) + ')'; g.fillRect(-36 + j * 8.4, -12, 4, 4); }
      for (j = 0; j < 5; j++) { g.fillStyle = 'rgba(255,214,130,0.8)'; g.fillRect(-22 + j * 8.4, -23, 4, 3); }
      g.fillStyle = '#ff5a4a'; g.fillRect(58, -6, 3, 3); g.fillStyle = '#fff'; g.fillRect(6, -42, 3, 3);
    } else {
      g.beginPath(); g.moveTo(-26, 0); g.lineTo(-20, 9); g.lineTo(20, 9); g.lineTo(30, -3); g.lineTo(-26, -3); g.fill();
      g.fillRect(-12, -15, 16, 12); g.fillRect(-4, -34, 2, 20); g.fillRect(10, -22, 2, 19);
      g.fillStyle = 'rgba(255,230,170,0.95)'; g.fillRect(-9, -12, 5, 5);
      g.fillStyle = '#6dffb0'; g.fillRect(26, -6, 3, 3); g.fillStyle = '#fff'; g.fillRect(-5, -38, 3, 3);
    }
    g.restore();
  }

  function draw(g, v) {
    var t = v.t, S = v.S, dawn = v.dawn || 0, power = v.power == null ? 1 : v.power;
    targets(S); ease(ships.hal, v.dt); ease(ships.ada, v.dt); ease(ships.nell, v.dt);
    var south = (v.lampX - NORTH_X) / (SOUTH_X - NORTH_X); // 0 north .. 1 south
    var storm = 1 - dawn;

    // sky
    var sky = g.createLinearGradient(0, 0, 0, HOR);
    sky.addColorStop(0, mix('#040912', '#27344f', dawn)); sky.addColorStop(1, mix('#16293a', '#e3a36b', dawn));
    g.fillStyle = sky; g.fillRect(0, 0, W, HOR + 2);
    if (dawn > 0.3) { g.globalAlpha = (dawn - 0.3) * 0.5; for (i = 0; i < stars.length; i++) { g.fillStyle = '#fff'; g.fillRect(stars[i].x, stars[i].y * 0.5, 1.2, 1.2); } g.globalAlpha = 1; }
    // cloud bands
    for (i = 0; i < 5; i++) {
      g.fillStyle = 'rgba(' + Math.floor(20 + 150 * dawn) + ',' + Math.floor(28 + 90 * dawn) + ',' + Math.floor(40 + 60 * dawn) + ',' + (0.35 * storm + 0.12) + ')';
      g.beginPath();
      var cy = 20 + i * 26, off = (t * (6 + i * 3)) % 240;
      for (var x = -240; x < W + 240; x += 120) g.ellipse(x + off + i * 37, cy + Math.sin(x + i) * 6, 130, 16 + i * 2, 0, 0, 6.3);
      g.fill();
    }
    // far headland (north)
    g.fillStyle = mix('#070d14', '#3a3340', dawn);
    g.beginPath(); g.moveTo(0, HOR + 2); g.lineTo(0, HOR - 26); g.quadraticCurveTo(60, HOR - 34, 120, HOR - 10); g.lineTo(165, HOR + 2); g.fill();

    // sea
    for (var row = 0; row < 18; row++) {
      var y = HOR + row * row * 0.62 + row * 3, amp = (1.5 + row * 0.55) * (0.35 + 0.65 * storm), sp = 0.7 + row * 0.08;
      var shade = row / 17;
      g.fillStyle = mix(mix('#12293a', '#060e16', shade), mix('#c98f68', '#2d4a5e', shade), dawn);
      g.beginPath(); g.moveTo(0, H); g.lineTo(0, y);
      for (x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x * 0.02 * (1.4 - shade * 0.6) + t * sp + row * 1.7) * amp + Math.sin(x * 0.047 + t * sp * 1.6 + row) * amp * 0.45);
      g.lineTo(W, H); g.fill();
    }

    // channel buoys (north) and reef marker
    var bl = Math.sin(t * 2.2) > 0.2 ? 1 : 0.15;
    buoy(g, 178, 232, '#ff4d3d', bl, t); buoy(g, 262, 246, '#55f0a0', 1.15 - bl, t);
    // north reef (where Halcyon can strike)
    g.fillStyle = shadeRock(0.25 * (1 - south) * power + dawn * 0.3);
    g.beginPath(); g.moveTo(40, 226); g.lineTo(58, 208); g.lineTo(72, 220); g.lineTo(92, 204); g.lineTo(118, 224); g.lineTo(135, 230); g.lineTo(40, 232); g.fill();

    // south rocks, lit by the lamp when it is on them
    var lit = Math.max(0, south) * power;
    for (i = 0; i < rocks.length; i++) {
      var p = rocks[i];
      g.fillStyle = shadeRock(lit * 0.75 + dawn * 0.35);
      g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (var k = 1; k < p.length; k++) g.lineTo(p[k][0], p[k][1]); g.fill();
      if (lit > 0.05) { g.strokeStyle = 'rgba(255,236,190,' + (lit * 0.55) + ')'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(p[1][0], p[1][1]); for (k = 2; k < p.length - 1; k++) g.lineTo(p[k][0], p[k][1]); g.stroke(); }
      // surf
      g.fillStyle = 'rgba(220,235,240,' + (0.10 + 0.35 * lit) * storm + ')';
      for (k = 0; k < 7; k++) { var sx = p[0][0] + (p[p.length - 1][0] - p[0][0]) * (k / 6); g.beginPath(); g.ellipse(sx, 236 + Math.sin(t * 2 + k + i) * 2, 13, 2.2 + Math.sin(t * 3 + k) * 1.2, 0, 0, 6.3); g.fill(); }
    }
    // south marker post
    g.fillStyle = shadeRock(lit * 0.6 + dawn * 0.3); g.fillRect(724, 204, 3, 30); g.fillRect(719, 204, 13, 4);

    // vessels
    drawHull(g, ships.hal, 'hal', t, (1 - south) * 0.5 * power + dawn);
    drawHull(g, ships.ada, 'ada', t, 0.3 * power + dawn);
    if (S.hal.done === 'aground' && !dawn) { // distress flare
      var fl = (t * 0.35) % 1; g.fillStyle = 'rgba(255,70,50,' + (1 - fl) + ')';
      g.beginPath(); g.arc(ships.hal.x + 10, ships.hal.y - 30 - fl * 90, 3 + fl * 3, 0, 6.3); g.fill();
    }
    var n = ships.nell;
    if (n.a > 0.01) { // a torch in a skiff
      var tw = 0.5 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 2.1);
      var vis = n.a * (S.nell.found ? 1 : Math.max(0, tw - 0.55) * 2.2 * (0.35 + 0.65 * south));
      g.save(); g.translate(n.x, n.y + Math.sin(t * 1.7) * 2.5); g.globalAlpha = Math.min(1, vis);
      if (S.nell.found) { g.fillStyle = shadeRock(0.2 + lit * 0.6 + dawn); g.beginPath(); g.moveTo(-9, 0); g.lineTo(-6, 4); g.lineTo(6, 4); g.lineTo(10, -1); g.fill(); g.fillRect(-1, -7, 2, 7); }
      g.fillStyle = 'rgba(255,224,150,' + (0.6 + 0.4 * tw) + ')'; g.beginPath(); g.arc(0, -8, 1.8 + tw, 0, 6.3); g.fill();
      g.restore();
    }

    // the lamp
    if (power > 0.02 && dawn < 0.9) {
      var bx = v.lampX + Math.sin(t * 0.8) * 16, by = 222;
      g.save(); g.globalCompositeOperation = 'lighter';
      var beam = g.createLinearGradient(480, -60, bx, by + 80);
      var ba = 0.34 * power * (1 - dawn) * (0.92 + 0.08 * Math.sin(t * 31));
      beam.addColorStop(0, 'rgba(255,240,200,' + ba + ')'); beam.addColorStop(0.75, 'rgba(255,232,170,' + ba * 0.45 + ')'); beam.addColorStop(1, 'rgba(255,232,170,0)');
      g.fillStyle = beam; g.beginPath(); g.moveTo(470, -60); g.lineTo(490, -60);
      var dx = bx - 480, dy = by + 60;
      g.lineTo(480 + dx * 1.35 + 95, dy * 1.35 - 60); g.lineTo(480 + dx * 1.35 - 95, dy * 1.35 - 60); g.fill();
      var pool = g.createRadialGradient(bx, by + 8, 4, bx, by + 8, 150);
      pool.addColorStop(0, 'rgba(255,236,180,' + 0.30 * power * (1 - dawn) + ')'); pool.addColorStop(1, 'rgba(255,236,180,0)');
      g.fillStyle = pool; g.beginPath(); g.ellipse(bx, by + 8, 150, 38, 0, 0, 6.3); g.fill();
      g.restore();
    }

    // rain
    if (storm > 0.05) {
      g.strokeStyle = 'rgba(170,200,220,' + 0.22 * storm + ')'; g.lineWidth = 1; g.beginPath();
      for (i = 0; i < rain.length; i++) {
        var r = rain[i]; r.y += r.v * v.dt; r.x -= r.v * 0.28 * v.dt;
        if (r.y > H) { r.y = -20; r.x = Math.random() * (W + 120); }
        g.moveTo(r.x, r.y); g.lineTo(r.x - r.l * 0.28, r.y + r.l);
      }
      g.stroke();
    }
    // lightning
    if (v.flash > 0.01) { g.fillStyle = 'rgba(200,220,255,' + v.flash * (v.reduceFlash ? 0.08 : 0.42) + ')'; g.fillRect(0, 0, W, H); }

    // window frame + vignette
    var vg = g.createRadialGradient(W / 2, H / 2, 150, W / 2, H / 2, 560);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    if (!v.noFrame) {
    g.fillStyle = '#05080b';
    g.fillRect(0, 0, W, 7); g.fillRect(0, H - 7, W, 7); g.fillRect(0, 0, 7, H); g.fillRect(W - 7, 0, 7, H);
    g.fillRect(W / 3 - 3, 0, 6, H); g.fillRect(2 * W / 3 - 3, 0, 6, H);
    // compass labels on the sill
    g.font = '600 11px ui-monospace, Consolas, monospace'; g.textAlign = 'center';
    g.fillStyle = 'rgba(232,190,120,' + (0.35 + 0.5 * (1 - Math.max(0, south))) + ')'; g.fillText('NORTH CHANNEL', NORTH_X, H - 38);
    g.fillStyle = 'rgba(232,190,120,' + (0.35 + 0.5 * Math.max(0, south)) + ')'; g.fillText('SOUTH GAP', SOUTH_X, H - 38);
    }
    if (power < 1) { g.fillStyle = 'rgba(0,0,0,' + (1 - power) * 0.55 + ')'; g.fillRect(0, 0, W, H); }
  }

  function buoy(g, x, y, col, a, t) {
    var by = y + Math.sin(t * 1.5 + x) * 2;
    g.fillStyle = '#0a0f14'; g.fillRect(x - 2, by - 12, 4, 13);
    g.globalAlpha = Math.max(0, Math.min(1, a)); g.fillStyle = col; g.beginPath(); g.arc(x, by - 14, 2.6, 0, 6.3); g.fill(); g.globalAlpha = 1;
  }
  function shadeRock(l) { l = Math.max(0, Math.min(1, l)); return 'rgb(' + Math.floor(3 + 99 * l) + ',' + Math.floor(5 + 92 * l) + ',' + Math.floor(8 + 81 * l) + ')'; }
  function mix(a, b, k) {
    k = Math.max(0, Math.min(1, k));
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    var r = (pa >> 16) + ((pb >> 16) - (pa >> 16)) * k, gr = ((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * k, bl = (pa & 255) + ((pb & 255) - (pa & 255)) * k;
    return '#' + (0x1000000 + ((r | 0) << 16) + ((gr | 0) << 8) + (bl | 0)).toString(16).slice(1);
  }

  root.Scene = { draw: draw, NORTH_X: NORTH_X, SOUTH_X: SOUTH_X, W: W, H: H };
})(window);
