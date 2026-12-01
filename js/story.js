/* MARROW LIGHT - story graph and rules. Pure logic, no DOM (also runs under node for tests). */
(function (root) {
  'use strict';

  var MAX_TX = 9;        // transmissions the generator can carry
  var TIDE_TICK = 5;     // South Gap is passable while tick <= TIDE_TICK
  var ADA_PATIENCE = 3;  // unanswered, Wren's Luck turns north on her own at this tick
  var HAL_PATIENCE = 4;  // unanswered, Halcyon starts in on her own at this tick
  var NELL_FROM = 3;     // the ebb races through the Gap from this tick until the tide is out: Nell's skiff needs the lamp south for all of it
  var MOB_TICK = 3;      // a ferry still lying off in this sea at this tick loses someone over the rail

  var STATIONS = {
    nell: { freq: 11, width: 1.8, label: 'NELL', who: 'UNKNOWN SIGNAL', khz: 2044 },
    tob:  { freq: 30, width: 3.2, label: 'SHORE', who: 'TOBIAS · SHORE STATION', khz: 2120 },
    ada:  { freq: 58, width: 3.2, label: 'WREN', who: "ADA QUILL · TRAWLER WREN'S LUCK", khz: 2232 },
    hal:  { freq: 84, width: 3.2, label: 'HALCYON', who: 'CAPT. IDRIS VALE · FERRY HALCYON', khz: 2336 }
  };

  function create() {
    return {
      tick: 0, lamp: 'north', over: false, final: null,
      act: 1, a2: null,
      at: { tob: 't_intro', ada: 'a_call', hal: 'h_call', nell: 'n_call', life: 'l_off' },
      heard: { tob: false, ada: false, hal: false, nell: false, life: false },
      delay: { tob: 0, ada: 0, hal: 0, nell: 0, life: 0 },
      readyTick: { tob: 0, ada: 0, hal: 0, nell: 0, life: 0 },
      met: { tob: false, ada: false, hal: false, nell: false, life: false },
      used: {},
      ada: { route: null, done: null, rescue: false },
      hal: { mode: 'waiting', trust: 0, done: null, arrive: 99, shortUntil: 99, escort: false, holdUntil: 99, mob: false },
      nell: { found: false, done: null, lampPromise: false, wrecked: false, safe: false },
      knows: { nell: false },
      tideAnnounced: false,
      events: []
    };
  }

  function go(S, st, id, delay, waitTicks) {
    S.at[st] = id; S.heard[st] = false; S.delay[st] = delay || 0;
    S.readyTick[st] = S.tick + (waitTicks || 0);
  }
  function ev(S, text, kind) { S.events.push({ text: text, kind: kind || 'log' }); }
  function tideOpen(S) { return S.tick <= TIDE_TICK; }

  // ---- choice sets -------------------------------------------------------
  function halMenu(S) {
    var c = [];
    var m = S.hal.mode;
    if (S.hal.done) return c;
    if (m !== 'approach') c.push({ t: 'The lamp is on the North Channel. Come in.', fx: function (S) {
      if (S.lamp === 'north') { S.hal.mode = 'approach'; S.hal.arrive = S.tick + 2; go(S, 'hal', 'h_in'); }
      else { S.hal.trust -= 1; go(S, 'hal', 'h_lie'); }
    } });
    if (m === 'waiting') {
      c.push({ t: 'Captain, hold offshore. A sinking trawler gets the lamp first.', fx: function (S) { go(S, 'hal', 'h_why'); } });
      if (!S.used.h_pos) c.push({ t: "What's your position and draught?", fx: function (S) { S.used.h_pos = 1; go(S, 'hal', 'h_pos'); } });
    }
    if (m === 'blind') {
      c.push({ t: 'I was wrong to order you. Three crew, failing pumps, ten minutes. Then the lamp is yours.', fx: function (S) {
        S.hal.trust += 1; S.hal.mode = 'holding'; S.hal.holdUntil = S.tick + 4; go(S, 'hal', 'h_sorry');
      } });
    }
    if (S.ada.route === 'north' && !S.ada.done && !S.used.h_escort_no) {
      c.push({ t: "Wren's Luck is sinking in the Channel ahead of you. Will you take her crew?", fx: function (S) {
        if (S.hal.trust >= 1) { S.hal.escort = true; S.ada.done = 'ferry'; go(S, 'hal', 'h_escort_yes'); go(S, 'ada', 'a_ferry', 5); }
        else { S.used.h_escort_no = 1; go(S, 'hal', 'h_escort_no'); }
      } });
    }
    if ((m === 'holding' || m === 'short') && S.nell.found && !S.nell.done && !S.used.h_ride_no) {
      c.push({ t: "There's a child on the south rocks. I need the lamp there all night. Can you ride it out at sea?", fx: function (S) {
        if (S.hal.trust >= 1) { S.hal.mode = 'dawn'; S.hal.done = 'dawn'; go(S, 'hal', 'h_ride'); }
        else { S.used.h_ride_no = 1; go(S, 'hal', 'h_ride_no'); }
      } });
    }
    return c;
  }

  function tobMenu(S) {
    var c = [];
    if (!S.used.t_how && S.tick === 0) c.push({ t: 'What do I need to know?', free: true, fx: function (S) { S.used.t_how = 1; go(S, 'tob', 't_how'); } });       // the rest of his briefing: costs nothing, and can be skipped
    if (!S.used.t_appr) c.push({ t: 'Which approach is safer?', fx: function (S) { S.used.t_appr = 1; go(S, 'tob', 't_appr'); } });
    if (!S.used.t_vale) c.push({ t: 'How do I talk to the ferry captain?', fx: function (S) { S.used.t_vale = 1; go(S, 'tob', 't_vale'); } });
    if (!S.used.t_else && !S.nell.found) c.push({ t: 'Is anyone else out tonight?', fx: function (S) { S.used.t_else = 1; S.knows.nell = true; go(S, 'tob', 't_else'); } });
    if (S.nell.found && !S.nell.done && !S.used.t_nell) c.push({ t: 'Tobias. Nell is out here. She is adrift in the South Gap.', fx: function (S) { S.used.t_nell = 1; go(S, 'tob', 't_nell'); } });
    return c;
  }

  // ---- nodes -------------------------------------------------------------
  // text: line spoken by the station. auto: follow-on node once heard.
  // route(S): redirect resolved at the moment the line is delivered.
  // choices(S): replies (each costs one transmission).
  var N = {
    // TOBIAS
    t_intro: { st: 'tob', text: "Marrow Light, this is the shore station. Tobias. You're the relief keeper? Good. Listen. My leg is broken and that generator is dying, so tonight it's you.", auto: 't_menu' },
    t_how: { st: 'tob', text: "There are boats out in this. Turn the dial until you find them. The lamp only holds one approach at a time, north or south. And every time you key that microphone, the generator gets weaker. Spend your words like matches.", auto: 't_menu' },
    t_menu: { st: 'tob', text: null, choices: tobMenu },
    t_appr: { st: 'tob', text: "North Channel is deep and wide, but it's the long way round. South Gap is quick, and it's all teeth. Nothing bigger than a trawler, and nothing at all once the tide drops. Whichever way you send them, keep the lamp there until they're through.", auto: 't_menu' },
    t_vale: { st: 'tob', text: "Idris Vale? Proud as a cathedral. Don't order him, and don't beg him. Give him numbers. That man would sail into hell for a good number.", auto: 't_menu' },
    t_else: { st: 'tob', text: "Shouldn't be. Although... Nell's skiff wasn't on the slip at supper. My granddaughter. She'll have gone to her mother's. She will have. Why? What have you heard? Try the bottom of the dial. Her little set never had the power for anything else.", auto: 't_menu' },
    t_nell: { st: 'tob', text: "No. No, she... Keeper, listen to me. That lamp stays south. You hear me? Whatever Vale says. Whatever anyone says. Please.", auto: 't_menu' },

    // ADA
    a_call: { st: 'ada',
      text: "Marrow Light, Marrow Light, this is Wren's Luck. We've sprung a plank and the pumps are losing. Three of us aboard. I can make the South Gap in ten minutes if I can see it, or the North Channel in thirty if the pumps hold. They won't. Tell me where to point her.",
      choices: function () { return [
        { t: 'Take the South Gap. The lamp will be on it.', fx: function (S) { S.ada.route = 'south'; go(S, 'ada', 'a_south_ack'); } },
        { t: 'Go north. The Channel is safer.', fx: function (S) { S.ada.route = 'north'; go(S, 'ada', 'a_north_ack'); } }
      ]; } },
    a_gone_north: { st: 'ada', text: "Marrow Light, Wren's Luck. I can't sit here waiting on a dead radio. We are turning north for the Channel, and praying. If you can hear me, find me some help.", auto: 'a_north2', autoDelay: 2, autoWait: 1, idle: "Wren's Luck is labouring north. She will call." },
    a_south_ack: { st: 'ada', text: "South Gap. Right. Put that lamp on the rocks and keep it there. I'll call you from the mouth.", auto: 'a_gap', autoDelay: 2, autoWait: 1, idle: "Wren's Luck is running for the Gap. She will call from the mouth." },
    a_gap: { st: 'ada', route: function (S) {
        if (!tideOpen(S)) return 'a_gap_dry';
        return S.lamp === 'south' ? 'a_gap_lit' : 'a_gap_dark';
      } },
    a_gap_lit: { st: 'ada', text: "Marrow Light, I'm at the mouth of the Gap and I can see every tooth in it. Bless your lamp. Say the word.",
      choices: function (S) {
        var c = [{ t: "Go. I'm holding the lamp on you.", fx: function (S) { S.ada.done = 'home'; go(S, 'ada', 'a_through'); } }];
        if (S.nell.found && !S.nell.done) c.push({ t: "Ada, there's a child adrift in the Gap. A skiff. Can you reach her?", fx: function (S) { S.ada.rescue = true; go(S, 'ada', 'a_nell'); } });
        return c;
      } },
    a_gap_dark: { st: 'ada', text: "Marrow Light, I'm at the mouth of the Gap and it's black as a boot. Where's my lamp, Keeper? I am not guessing at rocks.",
      choices: function () { return [
        { t: 'The lamp is coming round to you now.', fx: function (S) { S.lamp = 'south'; go(S, 'ada', 'a_gap', 2); } },
        { t: 'Turn back. Go north.', fx: function (S) { S.ada.route = 'north'; go(S, 'ada', 'a_north_ack'); } }
      ]; } },
    a_gap_dry: { st: 'ada', text: "The Gap's draining out from under me, Keeper. We've left it too late. Coming about for the north, and God help my pumps.", onHeard: function (S) { S.ada.route = 'north'; }, auto: 'a_north2', autoDelay: 2, autoWait: 1, idle: "Wren's Luck is labouring north. She will call." },
    a_nell: { st: 'ada', text: "A child? In this? ...Of course there is. Hold that lamp dead still on the rocks, Keeper. Dead still. Kit! Get the boathook!", auto: 'a_nell2', autoDelay: 2, autoWait: 1, idle: 'Shouting over the open microphone. A boathook. Someone counting.' },
    a_nell2: { st: 'ada', route: function (S) { return S.lamp === 'south' ? 'a_nell2_ok' : 'a_nell2_dark'; } },
    a_nell2_ok: { st: 'ada', text: "Got her! She's aboard, she's soaked, and she's furious about her oar. We're through the Gap. Wren's Luck is coming home, with one extra.",
      onDeliver: function (S) { S.ada.done = 'home'; S.nell.done = 'ada'; } },
    a_nell2_dark: { st: 'ada', text: "The lamp! Keeper, the lamp's gone, I can't see her!",
      choices: function () { return [
        { t: "It's back. It's back on you.", fx: function (S) { S.lamp = 'south'; go(S, 'ada', 'a_nell2', 2); } }
      ]; } },
    a_through: { st: 'ada', text: "We're through. Flat water. I can see the harbour lights. Whoever you are, Keeper, I owe you a drink the size of a bucket." },
    a_north_ack: { st: 'ada', text: "North. The long way. Then it's a race between the harbour and my pumps, and my money's on neither. Wren's Luck, turning north.", auto: 'a_north2', autoDelay: 2, autoWait: 1, idle: "Wren's Luck is labouring north. She will call." },
    a_north2: { st: 'ada', text: "Marrow Light, Wren's Luck. The engine room is knee deep. We are not going to make the Channel on our own. If there's anyone out here bigger than us, now is the time.",
      choices: function (S) { return S.used.a_north2 ? [] : [
        { t: "The ferry Halcyon is near you. I'll ask her to stand by.", fx: function (S) { S.used.a_north2 = 1; go(S, 'ada', 'a_north_wait'); } },
        { t: "Keep pumping. You're close.", fx: function (S) { S.used.a_north2 = 1; go(S, 'ada', 'a_pump'); } }
      ]; } },
    a_north_wait: { st: 'ada', text: "Then ask her nicely. We'll be the ones waving." },
    a_pump: { st: 'ada', text: "Close. Sure. I'll tell the pumps you said so." },
    a_ferry: { st: 'ada', text: "Halcyon's alongside. Big, ugly, beautiful ferry. We're climbing the nets. ...Goodbye, Wren. She was a good boat, Keeper." },

    // HALCYON
    h_call: { st: 'hal', text: "Marrow Light, this is the ferry Halcyon, Captain Vale commanding. Thirty-one passengers. Lightning has cooked my compass. I need your lamp fixed on the North Channel and I need it now. Confirm.", auto: 'h_menu' },
    h_menu: { st: 'hal', text: null, choices: halMenu },
    h_pos: { st: 'hal', text: "Two miles north-east, and drawing eleven feet. So whatever you are about to suggest, it had better not be the South Gap.", auto: 'h_menu' },
    h_lie: { st: 'hal', text: "I am looking at your tower, Keeper, and that beam is pointing at the wrong ocean. Do not lie to a man with thirty-one passengers. Now. The lamp.", auto: 'h_menu' },
    h_why: { st: 'hal', text: "Hold offshore? In this? Give me one reason I can write in a logbook.",
      choices: function () { return [
        { t: "Because the lighthouse says so. That's an order.", fx: function (S) { S.hal.trust -= 1; S.hal.mode = 'blind'; S.hal.arrive = S.tick + 2; go(S, 'hal', 'h_order'); } },
        { t: 'Three crew, failing pumps, ten minutes to clear the Gap. Then the lamp is yours.', fx: function (S) { S.hal.trust += 1; S.hal.mode = 'holding'; S.hal.holdUntil = S.tick + 4; go(S, 'hal', 'h_numbers'); } },
        { t: "Please, Captain. They'll drown.", fx: function (S) { S.hal.mode = 'short'; S.hal.shortUntil = S.tick + 2; go(S, 'hal', 'h_plead'); } }
      ]; } },
    h_order: { st: 'hal', text: "The lighthouse does not give me orders. Halcyon is coming in. Find me that lamp, or explain yourself to the harbour board.", auto: 'h_menu' },
    h_numbers: { st: 'hal', text: "Three crew. Ten minutes. ...Now that, I can write down. Halcyon is holding position. I am timing you, Keeper.", auto: 'h_menu' },
    h_plead: { st: 'hal', text: "Everybody drowns eventually. ...Five minutes. Not for you. For them.", auto: 'h_menu' },
    h_sorry: { st: 'hal', text: "An apology and a number. Rarer than a calm sea. Halcyon, holding.", auto: 'h_menu' },
    h_in: { st: 'hal', text: "I have your light, fine on the port bow. Bringing her in slowly. Hold it there. ...And Keeper? Steady hand, for a relief.", auto: 'h_menu' },
    h_escort_yes: { st: 'hal', text: "Halcyon does not leave sailors in the water. Rigging the scramble nets. Tell her to look for a great many lights.", auto: 'h_menu' },
    h_escort_no: { st: 'hal', text: "I have thirty-one of my own, Keeper, and a compass that thinks north is a rumour. You have given me no reason to gamble them. No.", auto: 'h_menu' },
    h_ride: { st: 'hal', text: "A child. ...Thirty-one passengers are about to be very sick and very alive. Halcyon will stand off until dawn. Keep your lamp where it is needed.", auto: 'h_menu' },
    h_ride_no: { st: 'hal', text: "You have given me no reason to believe a word you say. The lamp, Keeper.", auto: 'h_menu' },

    // NELL
    n_call: { st: 'nell', text: "Hello? ...Is this the lighthouse? It's Nell. I took the skiff out to bring Grandad's tablets to the light, and the oar's gone. One of them. I can hear rocks. I'm not scared. ...I'm a bit scared.",
      onDeliver: function (S) { S.nell.found = true; },
      choices: function () { return [
        { t: 'Nell, stay low in the boat. Help is coming.', fx: function (S) { go(S, 'nell', 'n_stay'); } },
        { t: 'Where is the lamp from where you are?', fx: function (S) { go(S, 'nell', 'n_where'); } }
      ]; } },
    n_stay: { st: 'nell', text: "Okay. Staying low. ...You sound nice. Grandad said the new keeper would be useless.", auto: 'n_menu' },
    n_where: { st: 'nell', text: "It goes right over my head. When it's not on me I can hear the rocks more than I can see them. There's a gap in them. A big gap, and it's pulling.", auto: 'n_menu' },
    n_menu: { st: 'nell', text: null, choices: function (S) {
        if (S.nell.done || S.nell.lampPromise || S.ada.rescue) return [];
        return [{ t: "I'm putting the lamp on the rocks beside you. Fend off with the oar you have left.", fx: function (S) { S.lamp = 'south'; S.nell.lampPromise = true; go(S, 'nell', 'n_lamp'); } }];
      } },
    n_lamp: { st: 'nell', text: "I can see them! I can see all of them. Okay. Okay. I can do this. Don't move it. Promise?" },
    n_gone: { st: 'nell', text: null }       // her set is under water, or she is ashore: nothing more on this channel tonight
  };

  // ---- epilogue ----------------------------------------------------------
  var E = {
    e_open: "Marrow Light, keeper's log. Morning. Wind dropping. I'm writing this one myself, leg or no leg.",
    e_ada_home: "Wren's Luck came through the South Gap under the lamp and tied up before midnight. Ada Quill is asking after you, with a bucket.",
    e_ada_ferry: "Wren's Luck went down in the North Channel. Her crew watched her go from the rail of the Halcyon. All three of them.",
    e_ada_lost: "Wren's Luck did not come home. The lifeboat is still out looking. I'll not write more than that.",
    e_hal_home: "The Halcyon came up the North Channel on your light and landed thirty-one passengers, green and grateful.",
    e_hal_dawn: "The Halcyon stood off all night and came in at first light. Thirty-one passengers, sick as dogs, and not one of them wet.",
    e_hal_aground: "The Halcyon struck the north reef in the dark. Everyone got off in the boats. The ship did not. Captain Vale has asked for your name.",
    e_nell_ada: "And Nell. My Nell came home on the deck of a sinking trawler, wrapped in a net, complaining about an oar. You found her. Nobody else even knew to look.",
    e_nell_beach: "And Nell. She fended off the rocks by your lamp and walked up the south beach on her own two feet. She says the new keeper isn't useless.",
    e_nell_marker: "And Nell. They took her off the south marker at first light, blue with cold. She's alive. She asked me why the lamp went away. I had no answer for her.",
    e_nell_drift: "One more thing. A skiff nobody knew was out there came ashore on the south beach, lit home by a lamp that wasn't meant for it. My granddaughter was in it. She says she called, and called.",
    e_nell_unheard: "One more thing. They took my granddaughter off the south marker at first light. Alive. Barely. She was out there all night with a radio. There was a fourth signal, Keeper. You never found it.",
    e_hal_mob: "She did not wait for nothing. A passenger went over her rail while she lay off in that sea, waiting on your lamp. Mr Okafor, sixty. The lifeboat is still looking.",
    e_t_one: "All hands home but one. A man went over the Halcyon's rail while she waited on your word. Waiting isn't free, Keeper. Nothing out here is.",
    e_t_count: "Everyone you spoke to is breathing. The one who went over the rail never had a radio. Count him too.",
    e_t_wren: "Some nights the sea takes its share. That doesn't make it your fault. It doesn't make it not.",
    e_t_promise: "A promise on the radio is still a promise. Remember that, next storm.",
    e_t_reef: "A ship on the reef and nobody drowned. I've seen worse nights. Not many.",
    e_t_fourth: "Next time, turn the dial all the way. Both ends. There's always somebody quieter than the ones shouting."
  };
  var TITLES = {
    all: 'ALL HANDS BUT ONE', breathing: 'EVERYONE BREATHING', wren: "WREN'S LUCK",
    promise: 'A PROMISE ON THE RADIO', reef: 'THE NORTH REEF', fourth: 'THE FOURTH SIGNAL'
  };

  // ---- engine ------------------------------------------------------------
  function resolve(S, st) {
    var guard = 0, id = S.at[st], n = N[id];
    while (n && n.route && guard++ < 6) {
      var r = n.route(S);
      if (!r || r === id) break;
      id = r; S.at[st] = id; n = N[id];
    }
    return id;
  }

  /* What the station has for the player right now.
     {id, text, fresh} - fresh means the line has not been heard yet. */
  function pending(S, st) {
    if (S.heard[st]) { return { id: S.at[st], text: null, fresh: false }; }
    if (S.tick < S.readyTick[st]) { return { id: S.at[st], text: null, fresh: false, wait: true, idle: S.idle ? S.idle[st] : null }; }
    var id = resolve(S, st), n = N[id];
    if (n.text == null) { if (S.heard[st]) return { id: id, text: null, fresh: false }; markHeard(S, st); return pending(S, st); }
    return { id: id, text: typeof n.text === 'function' ? n.text(S) : n.text, fresh: true, tele: !!n.tele, spk: n.spk || n.st, who: n.who || null, say: n.say || null };
  }

  /* Called when a line starts to come through (state changes that happen "out there"). */
  function deliver(S, st) {
    var n = N[S.at[st]];
    S.met[st] = true;
    if (n.onDeliver) n.onDeliver(S);
  }

  /* Called when the line has been heard in full. Follows auto links. */
  function markHeard(S, st) {
    var n = N[S.at[st]];
    S.heard[st] = true;
    if (n.onHeard) n.onHeard(S);
    if (n.auto) {
      go(S, st, n.auto, n.autoDelay || 0, n.autoWait || 0);
      if (!S.idle) S.idle = {};
      S.idle[st] = n.idle || null;
    }
  }

  /* Let the night move on without speaking. Burns generator fuel like a transmission. */
  function wait(S) {
    if (S.over) return false;
    if (S.act === 2) { if (S.tick >= MAX2) return false; S.tick += 1; afterTick2(S); return true; }
    S.tick += 1; afterTick(S); return true;
  }

  function choices(S, st) {
    if (S.over || !S.heard[st]) return [];
    var n = N[S.at[st]];
    if (!n.choices) return [];
    var c = n.choices(S);
    if (S.act === 2 && S.tick >= MAX2) c = c.filter(function (x) { return x.free; });   // the crank is spent: only the log is left
    return c;
  }

  function choose(S, st, i) {
    var c = choices(S, st)[i];
    if (!c || S.over) return false;
    if (!c.free) S.tick += 1;
    c.fx(S);
    if (S.act === 2) { if (!c.free) afterTick2(S); } else if (!c.free) afterTick(S);
    return true;
  }

  function halArrive(S) {
    if (S.lamp === 'north') { S.hal.done = 'home'; ev(S, "Halcyon's lights swing into the North Channel. She is in.", 'good'); }
    else {
      S.hal.done = 'aground'; ev(S, "A ship's horn, long and wrong, from the north reef.", 'bad');
      if (S.hal.mob) { S.hal.mob = false; ev(S, "Halcyon's boats are in the water. One of them has the man who went over.", 'log'); }
    }
  }

  function afterTick(S) {
    var h = S.hal;
    if (!h.done) {
      if (h.mode === 'waiting' && S.tick >= HAL_PATIENCE) {
        h.mode = 'blind'; h.arrive = S.tick + 2;
        ev(S, 'Halcyon is not waiting for an answer. She is coming in.', 'warn');
      } else if (h.mode === 'holding' && S.tick >= h.holdUntil) {
        h.mode = 'blind'; h.arrive = S.tick + 2;
        ev(S, "Halcyon's ten minutes are long gone. She is coming in.", 'warn');
      } else if (h.mode === 'short' && S.tick >= h.shortUntil) {
        h.mode = 'blind'; h.arrive = S.tick + 2;
        ev(S, "Halcyon's five minutes are up. She is under way.", 'warn');
      } else if ((h.mode === 'blind' || h.mode === 'approach') && S.tick >= h.arrive) {
        halArrive(S);
      }
    }
    // Waiting is not free. A ferry still lying off in this sea loses someone over the rail.
    if (!h.mob && S.tick >= MOB_TICK && h.done !== 'home' && h.done !== 'aground') {
      h.mob = true; ev(S, 'A red flare from the Halcyon. Somebody has gone over her rail.', 'bad');
    } else if (S.tick === MOB_TICK - 1 && !h.done) ev(S, 'Halcyon is rolling her rails under out there. Nobody stands on that deck for long.', 'warn');
    // Nell's skiff is in the Gap whether you have found her or not. While the ebb races, she needs the lamp.
    var nl = S.nell;
    if (!nl.done && !nl.wrecked && !nl.safe && !S.ada.rescue) {
      if (S.tick >= NELL_FROM && S.tick <= TIDE_TICK && S.lamp !== 'south') {
        nl.wrecked = true; go(S, 'nell', 'n_gone');
        if (nl.found) { nl.done = 'marker'; ev(S, "Nell's signal breaks up. Then a small torch, high on the south marker. The skiff is gone.", 'bad'); }
        else ev(S, 'Wood splintering, somewhere in the dark of the South Gap. Then nothing.', 'warn');
      } else if (S.tick >= TIDE_TICK) {
        nl.safe = true; nl.done = nl.found ? 'beach' : 'drift'; go(S, 'nell', 'n_gone');
        ev(S, nl.found ? "Nell's skiff grounds on the south beach under your lamp. She is out of it and running." : 'A skiff, of all things, comes ashore on the south beach under your lamp.', 'good');
      } else if (S.tick === NELL_FROM - 1) ev(S, 'The ebb is starting to race through the South Gap. Anything small in there will need a light on the rocks until the tide is out.', 'warn');
    }
    if (!S.ada.route && !S.ada.done && S.tick >= ADA_PATIENCE) {
      S.ada.route = 'north'; go(S, 'ada', 'a_gone_north');
      ev(S, "Wren's Luck cannot wait any longer. She is turning north on her own.", 'warn');
    }
    if (!S.tideAnnounced && S.tick === TIDE_TICK) { ev(S, 'The tide is dropping. The South Gap will not be open much longer.', 'warn'); }
    if (!S.tideAnnounced && S.tick > TIDE_TICK) { S.tideAnnounced = true; ev(S, 'Low water. The South Gap is closed.', 'warn'); }
    if (S.tick >= MAX_TX) { S.over = true; }
  }

  function canStandDown(S) { if (S.act === 2) return !S.over && !!S.a2.logDone; return !S.over && !!S.ada.done && !!S.hal.done; }

  function finalize(S) {
    S.over = true;
    var a = S.ada.done, h = S.hal.done, n = S.nell.done;
    if (!a) {
      if (S.ada.rescue) { if (S.lamp === 'south') { a = 'home'; n = 'ada'; } else { a = 'lost'; } }
      else if (S.ada.route === 'south' && S.lamp === 'south' && (S.at.ada === 'a_gap' || S.at.ada === 'a_gap_lit')) a = 'home';
      else a = 'lost';
    }
    if (!h) {
      if (S.hal.mode === 'holding') h = (S.lamp === 'north') ? 'home' : 'dawn';
      else h = (S.lamp === 'north') ? 'home' : 'aground';
    }
    if (!n) {
      if (S.nell.wrecked) n = S.nell.found ? 'marker' : 'unheard';
      else if (S.nell.found) n = (S.lamp === 'south') ? 'beach' : 'marker';
      else n = (S.lamp === 'south') ? 'drift' : 'unheard';
    }
    var adaGood = a !== 'lost', halGood = h !== 'aground';
    var nellGood = (n === 'ada' || n === 'beach' || n === 'drift');
    var key;
    if (a === 'lost') key = 'wren';
    else if (S.nell.found && !nellGood) key = 'promise';
    else if (!halGood) key = 'reef';
    else if (!S.nell.found) key = 'fourth';
    else if (a === 'home' && h === 'home' && n === 'ada') key = 'all';
    else key = 'breathing';
    void adaGood;
    var mob = !!S.hal.mob && h !== 'aground';
    var lines = ['e_open', 'e_ada_' + a, 'e_hal_' + h];
    if (mob) lines.push('e_hal_mob');
    lines.push('e_nell_' + n, { all: 'e_t_one', breathing: 'e_t_count', wren: 'e_t_wren', promise: 'e_t_promise', reef: 'e_t_reef', fourth: 'e_t_fourth' }[key]);
    S.final = { ada: a, hal: h, nell: n, mob: mob, key: key, title: TITLES[key], lamp: S.lamp, lines: lines };
    return S.final;
  }

  // =====================================================================
  // ACT 2: THE LONG DARK. Starts from wherever Act 1 left the night.
  // The generator is dead: seven turns of the hand crank, a lamp that can only flash,
  // one lifeboat with one run, and a log that has to be written before dawn.
  // Lines without a voice file arrive "by teleprinter" (caption + printer clatter).
  // =====================================================================
  var MAX2 = 7;          // transmissions the crank set can carry
  var BAR_TICK = 5;      // the lifeboat must be committed before this many are spent
  var SIDE = { raft: 'south', marker: 'south', mob: 'south', reef: 'north', petrel: 'north' };   // where each one really is
  var CASE_SAY = {
    raft: "The raft from Wren's Luck. Three people.",
    reef: 'The ferry on the north reef. Thirty-one passengers.',
    marker: 'A child, on the south marker.',
    mob: 'A man overboard from the Halcyon.',
    petrel: 'The yacht Petrel, standing into the reef.'
  };
  var CASE_NAME = { raft: "THE RAFT FROM WREN'S LUCK", reef: 'HALCYON, ON THE NORTH REEF', marker: 'A CHILD ON THE SOUTH MARKER', mob: 'A MAN OVERBOARD FROM HALCYON', petrel: 'THE YACHT PETREL' };
  var WHO = {
    life: 'COXSWAIN ODUYA · THE LIFEBOAT', purser: 'BRYN · PURSER, FERRY HALCYON', petrel: 'YACHT PETREL · A WEAK SET',
    raft: "ADA QUILL · THE RAFT", nellshore: 'NELL · AT THE SHORE STATION', nell: 'NELL · ON THE SOUTH MARKER'
  };
  STATIONS.life = { freq: 45.5, width: 3.2, label: 'LIFEBOAT', who: WHO.life, khz: 2182 };

  function startAct2(S) {
    var F = S.final || finalize(S);
    var A = S.a2 = {
      F: F, cases: {}, target: null, datum: 'none', commit: null, quality: null, life: null, lampEnd: null,
      purser: false, truth: false, nellPromise: false, adaSearch: false, petrel: null,
      nellAshore: F.nell === 'ada' || F.nell === 'beach' || F.nell === 'drift',
      valeAsk: F.hal !== 'dawn', adaAsk: F.ada === 'home' && S.ada.route === 'south',
      logVale: null, logAda: null, logDone: false
    };
    if (F.ada === 'lost') A.cases.raft = true;
    if (F.hal === 'aground') A.cases.reef = true; else if (F.mob) A.cases.mob = true;
    if (F.nell === 'marker' || F.nell === 'unheard') A.cases.marker = true;
    var n = 0, k; for (k in A.cases) n++;
    if (n < 2 || (!A.cases.raft && !A.cases.reef)) A.cases.petrel = true;           // nobody gets an easy second half: one lamp, one lifeboat, more people than both
    S.act = 2; S.over = false; S.tick = 0; S.events = []; S.used = {}; S.idle = {};
    ['tob', 'ada', 'hal', 'nell', 'life'].forEach(function (st) { S.heard[st] = false; S.delay[st] = 0; S.readyTick[st] = 0; });
    S.at.tob = 'b_open'; S.at.life = 'm_call';
    S.at.ada = F.ada === 'home' ? 'a2_afloat' : F.ada === 'lost' ? 'a2_raft' : 'x_silent';
    S.at.hal = F.hal === 'aground' ? 'v2_call' : A.cases.mob ? 'v2_mob' : 'x_silent';
    S.at.nell = A.cases.marker ? 'n3_call' : A.cases.petrel ? 'y_call' : 'x_silent';
    S.met.life = false;
    return A;
  }
  function liveCases(S) { var out = [], k; for (k in S.a2.cases) out.push(k); return out; }

  function lifeMenu(S) {
    var A = S.a2, c = [];
    if (A.life || A.commit != null) return c;
    if (!A.target) {
      liveCases(S).forEach(function (k) {
        c.push({ t: CASE_SAY[k], free: true, fx: function (S) { S.a2.target = k; go(S, 'life', 'm_' + k); } });
      });
      return c;
    }
    c.push({ t: 'Go. Steer for my flashes.', fx: function (S) {
      var A = S.a2; A.commit = S.tick;
      A.quality = (A.target === 'raft' || A.target === 'mob') ? (A.datum === 'good' ? 'good' : 'blind') : 'good';
      go(S, 'life', A.quality === 'good' ? 'm_go_good' : 'm_go_blind');
    } });
    if (liveCases(S).length > 1) c.push({ t: 'Wait. Change of plan.', free: true, fx: function (S) { S.a2.target = null; go(S, 'life', 'm_menu'); } });
    return c;
  }
  function tob2Menu(S) {
    var A = S.a2, c = [];
    if (A.life) return c;
    var needs = (A.cases.raft || A.cases.mob) && A.datum !== 'good';
    if (needs && A.nellAshore && !S.used.n2_set) c.push({ t: 'Put Nell on. Ask her which way the water was running.', fx: function (S) { S.used.n2_set = 1; go(S, 'tob', 'n2_set'); } });
    if (needs && !A.nellAshore && !S.used.t2_set) c.push({ t: 'Tobias, which way does the water set tonight?', fx: function (S) { S.used.t2_set = 1; if (S.a2.datum === 'none') S.a2.datum = 'guess'; go(S, 'tob', 't2_set'); } });
    return c;
  }
  function lifeArrive(S) {
    var A = S.a2, ok = A.quality === 'good' && S.lamp === SIDE[A.target];
    A.life = ok ? 'found' : 'empty'; A.lampEnd = S.lamp;       // everything that steers by the flash steered by this one
    go(S, 'life', ok ? (A.target === 'marker' ? 'm_found_nell' : 'm_found') : 'm_notfound');
    go(S, 'tob', 't2_log');
    ev(S, ok ? 'A green flare to the ' + SIDE[A.target] + '. The lifeboat has someone.' : 'The lifeboat is showing a white light. She has found nothing.', ok ? 'good' : 'bad');
  }
  function afterTick2(S) {
    var A = S.a2;
    if (A.life) return;
    if (A.commit != null) { if (S.tick >= A.commit + 2 || S.tick >= MAX2) lifeArrive(S); }
    else if (S.tick >= BAR_TICK) {
      A.life = 'never'; A.lampEnd = S.lamp; go(S, 'life', 'm_bar'); go(S, 'tob', 't2_log');
      ev(S, 'The harbour bar has closed. The lifeboat cannot launch tonight.', 'bad');
    } else if (S.tick === BAR_TICK - 1) ev(S, 'The harbour bar is closing. The lifeboat must be sent on the next transmission, or not at all.', 'warn');
  }

  function teleCases(S) {
    return 'TELEPRINTER FROM SHORE. THE CRANK SET HAS SEVEN TRANSMISSIONS IN IT. THE LAMP FLASHES NORTH OR SOUTH, AND BOATS STEER FOR THE FLASH. '
      + 'THE LIFEBOAT IS ON 2182. THE HARBOUR BAR SHUTS AFTER THE FIFTH. IN THE WATER TONIGHT: ' + liveCases(S).map(function (k) { return CASE_NAME[k]; }).join('. ') + '. SHE CAN GO ONCE.';
  }

  function valeChoices(S) { return [
    { t: 'It goes in the log, Captain. All of it.', free: true, fx: function (S) { S.a2.logVale = 'true'; go(S, 'tob', 't2_ask'); } },
    { t: S.a2.F.hal === 'aground' ? 'The log will say the lamp failed him.' : 'The log will say the buoy was unlit.', free: true, fx: function (S) { S.a2.logVale = 'kind'; go(S, 'tob', 't2_ask'); } }
  ]; }
  function adaSearchChoices(S) { return (S.a2.cases.mob && !S.a2.adaSearch && !S.a2.life) ? [{ t: "There's a man in the water north of the tower. Can you search for him?", fx: function (S) { S.a2.adaSearch = true; go(S, 'ada', 'a2_search'); } }] : []; }
  /* Teleprinter capitals -> the sentence that will be spoken once the line has a voice. */
  function sayOf(t) {
    var x = t.toLowerCase().replace(/(^|[.!?]\s+|\s'|^'|\.\.\.)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    [['marrow light', 'Marrow Light'], ['halcyon', 'Halcyon'], ["wren's luck", "Wren's Luck"], ['kit', 'Kit'], ['hallam', 'Hallam'], ['dee', 'Dee'], ['mr okafor', 'Mr Okafor'], ['bryn', 'Bryn'],
     ['petrel', 'Petrel'], ['keeper', 'Keeper'], ['captain vale', 'Captain Vale'], ['ada quill', 'Ada Quill'], ['oduya', 'Oduya'], ['gap', 'Gap']]
      .forEach(function (pr) { x = x.replace(new RegExp('\\b' + pr[0] + '\\b', 'gi'), pr[1]); });
    return x.replace(/\bi\b(?!')/g, 'I').replace(/\bi'(m|ll|ve|d)\b/g, "I'$1");
  }
  var N2 = {
    x_silent: { st: 'tob', text: null },
    l_off: { st: 'life', text: null },
    // SHORE: Tobias, and Nell if she got home
    b_open: { st: 'tob', text: "Still there, Keeper? Good. That was the easy half. The generator's dead. It's the hand crank now, and one lifeboat. The rest I'm sending by teleprinter. Read it.", auto: 'b_brief' },
    b_brief: { st: 'tob', tele: true, text: teleCases, auto: 'b_after' },
    b_after: { st: 'tob', route: function (S) { return S.a2.nellAshore ? 'n2_hello' : 't2_menu'; } },
    n2_hello: { st: 'tob', spk: 'nell', who: 'nellshore', text: "It's me. Grandad says I'm not allowed the microphone. I've got the microphone.", auto: 't2_menu' },
    t2_menu: { st: 'tob', text: null, choices: tob2Menu },
    n2_set: { st: 'tob', spk: 'nell', who: 'nellshore', text: "I know where things go. I was a thing. The water took me round the point and straight at the Gap, pulling south the whole time. Anything that goes in off the north reef comes past the Gap. I'd bet my other oar.",
      onDeliver: function (S) { S.a2.datum = 'good'; }, auto: 't2_menu' },
    t2_set: { st: 'tob', tele: true, text: 'SOUTH ON THE EBB, MOST NIGHTS. MOST. I WOULD NOT BET A LIFE ON MOST. THE ONE WHO WOULD KNOW FOR CERTAIN HAS BEEN IN THAT WATER TONIGHT, AND SHE IS NOT HERE WITH ME.', auto: 't2_menu' },
    t2_log: { st: 'tob', tele: true, text: 'NEAR DAWN. THE HARBOUR BOARD READS THIS LOG BEFORE BREAKFAST AND DECIDES WHO KEEPS A TICKET. I WILL WRITE WHAT YOU TELL ME TO WRITE.', auto: 't2_ask' },
    t2_ask: { st: 'tob', route: function (S) { var A = S.a2; return (A.valeAsk && !A.logVale) ? 't2_vale' : (A.adaAsk && !A.logAda) ? 't2_ada' : 't2_close'; } },
    t2_vale: { st: 'tob', route: function (S) { return S.a2.F.hal === 'aground' ? 't2_vale_reef' : 't2_vale_buoy'; } },
    t2_vale_reef: { st: 'tob', tele: true, text: "CAPTAIN VALE SENDS THIS BY HAND: 'KEEPER. IF THE LOG SAYS I CAME IN AGAINST YOUR LAMP, I DO NOT SAIL AGAIN. I AM SIXTY-ONE. I ASK ONCE, AND I WILL NOT HOLD YOUR ANSWER AGAINST YOU.'", choices: valeChoices },
    t2_vale_buoy: { st: 'tob', tele: true, text: "CAPTAIN VALE SENDS THIS BY HAND: 'KEEPER. I TOUCHED THE REEF BUOY COMING IN, BEFORE YOUR LAMP CAME ROUND. IF THAT IS IN THE LOG, I DO NOT SAIL AGAIN. I AM SIXTY-ONE. I ASK ONCE, AND I WILL NOT HOLD YOUR ANSWER AGAINST YOU.'", choices: valeChoices },
    t2_ada: { st: 'tob', tele: true, text: "AND ADA QUILL, ON THE HARBOUR TELEPHONE: 'IF THE LOG SAYS THE LIGHTHOUSE SENT ME THROUGH THE GAP, THE INSURERS HANG IT ON YOU AND THE BOARD PULLS YOUR POST. IF IT SAYS I CHOSE IT, THEY PULL MY TICKET INSTEAD. I HAVE A TICKET. YOU HAVE NOTHING YET. LET IT BE ME.'",
      choices: function () { return [
        { t: 'I gave the order. That is what it will say.', free: true, fx: function (S) { S.a2.logAda = 'mine'; go(S, 'tob', 't2_ask'); } },
        { t: 'Thank you, Ada. It will say you chose it.', free: true, fx: function (S) { S.a2.logAda = 'hers'; go(S, 'tob', 't2_ask'); } }
      ]; } },
    t2_close: { st: 'tob', tele: true, text: 'THEN THAT IS THE LOG. BANK THE CRANK, KEEPER. IT IS NEARLY LIGHT.', onDeliver: function (S) { S.a2.logDone = true; } },

    // THE LIFEBOAT
    m_call: { st: 'life', tele: true, say: 'Lifeboat to Marrow Light. Coxswain Oduya. I have fuel for one run, and forty minutes before the bar closes behind me. Tell me who is in the water. And do not tell me everyone.', text: 'LIFEBOAT TO MARROW LIGHT. COXSWAIN ODUYA. I HAVE FUEL FOR ONE RUN AND FORTY MINUTES BEFORE THE BAR CLOSES BEHIND ME. TELL ME WHO IS IN THE WATER, AND DO NOT TELL ME EVERYONE.', auto: 'm_menu' },
    m_menu: { st: 'life', text: null, choices: lifeMenu },
    m_raft: { st: 'life', tele: true, text: 'A RAFT MOVES. WHERE SHE WENT DOWN IS NO USE TO ME WITHOUT THE SET OF THE WATER. IF YOU DO NOT KNOW IT, FIND SOMEONE WHO HAS BEEN IN IT TONIGHT. THEN FLASH THE SIDE SHE WILL BE ON, AND SAY GO.', auto: 'm_menu' },
    m_reef: { st: 'life', tele: true, text: 'A FERRY ON A REEF IS NOT SINKING. IT IS SITTING. THIRTY-ONE COLD PEOPLE, ALIVE. I CAN TAKE THEM OFF, AND IT USES THE WHOLE RUN. BE SURE NOBODY ELSE IS COUNTING ON IT. FLASH NORTH AND SAY GO.', auto: 'm_menu' },
    m_marker: { st: 'life', tele: true, text: 'A CHILD. ON THE SOUTH MARKER. FLASH SOUTH AND KEEP FLASHING. I AM NOT LOOKING FOR A POST IN THE DARK. I AM LOOKING FOR YOUR LIGHT. SAY GO.', auto: 'm_menu' },
    m_mob: { st: 'life', tele: true, text: 'ONE MAN IN THIS WATER HAS PERHAPS FIFTEEN MINUTES. I NEED WHERE, WHEN, AND THE SET. HIS CAPTAIN KNOWS TWO OF THOSE. FIND THE THIRD. THEN FLASH THE SIDE HE WILL BE ON, AND SAY GO.', auto: 'm_menu' },
    m_petrel: { st: 'life', tele: true, text: "A YACHT FOLLOWING A FERRY'S LIGHTS. OF COURSE. FLASH NORTH AND HOLD IT: THEY STEER BY THE ONLY THING THEY CAN SEE. SAY GO AND I WILL FETCH THEM OFF.", auto: 'm_menu' },
    m_go_good: { st: 'life', tele: true, text: 'THAT IS A POSITION I CAN STEER FOR. LIFEBOAT IS COMMITTED. KEEP THAT LAMP DOING EXACTLY WHAT IT IS DOING.', auto: 'm_out' },
    m_go_blind: { st: 'life', tele: true, text: 'THAT IS A GUESS. I WILL GO AND LOOK AT YOUR GUESS, KEEPER. PRAY IT IS A GOOD ONE.', auto: 'm_out' },
    m_out: { st: 'life', text: null },
    m_found: { st: 'life', tele: true, say: 'Lifeboat has them! Cold, sick, and extremely talkative. Coming home.', text: 'LIFEBOAT HAS THEM. COLD, SICK AND EXTREMELY TALKATIVE. COMING HOME.' },
    m_found_nell: { st: 'life', text: 'Lifeboat has her. One small girl, one dead torch, still giving orders. Coming home.' },
    m_notfound: { st: 'life', tele: true, text: 'LIFEBOAT IS WHERE YOUR LIGHT SENT ME. THERE IS NOTHING HERE BUT WATER. I HAVE TO TURN FOR THE BAR.' },
    m_bar: { st: 'life', tele: true, text: 'MARROW LIGHT, THE BAR IS SHUTTING. I CANNOT LAUNCH INTO THAT NOW. WHOEVER IS OUT THERE HAS THE NIGHT TO GET THROUGH. I AM SORRY.' },

    // HALCYON: aground, or afloat with a man in the water
    v2_call: { st: 'hal', tele: true, text: 'HALCYON TO MARROW LIGHT. FAST ON THE NORTH REEF, LISTING FOUR DEGREES, PUMPS HOLDING. NO CASUALTIES. I SAY AGAIN, NO CASUALTIES. I WOULD BE OBLIGED IF THE LIFEBOAT CAME TO US FIRST. I HAVE THIRTY-ONE REASONS.',
      auto: 'p_bryn', autoDelay: 2, autoWait: 1, idle: "Halcyon's key has gone quiet. Someone else aboard is trying a handset." },
    p_bryn: { st: 'hal', tele: true, spk: 'unknown', who: 'purser', text: 'LIGHTHOUSE, THIS IS BRYN, THE PURSER. HE WILL NOT SAY IT. THERE IS WATER IN THE FORWARD HOLD. THE WATERTIGHT DOOR IS SHUT WITH TWO CREW BEHIND IT, PUMPING. HALLAM AND DEE. HE TOLD US NOT TO TELL YOU.',
      onDeliver: function (S) { S.a2.purser = true; },
      choices: function (S) { return S.a2.truth ? [] : [{ t: 'Captain. Tell me about the forward hold.', fx: function (S) { S.a2.truth = true; go(S, 'hal', 'v2_truth'); } }]; } },
    v2_truth: { st: 'hal', tele: true, text: '...TWO MEN. THEY VOLUNTEERED. THE DOOR HOLDS AS LONG AS THEY PUMP. IF THE LIFEBOAT COMES HERE FIRST, THEY WALK OUT. IF SHE GOES ELSEWHERE, THEY PUMP UNTIL DAWN AND I STAND AT THAT DOOR AND COUNT. THAT IS THE WHOLE TRUTH. DO WITH IT WHAT A KEEPER DOES.' },
    v2_mob: { st: 'hal', tele: true, text: 'HALCYON TO MARROW LIGHT. PASSENGER OVERBOARD. MR OKAFOR, SIXTY, WENT OVER THE PORT RAIL WHILE WE LAY OFF WAITING ON YOUR LAMP, HALF A MILE NORTH OF YOUR TOWER. THERE IS A LIT LIFEBUOY IN THE WATER. I DO NOT HAVE HIM.',
      choices: function (S) { return S.used.v2_set ? [] : [{ t: 'Which way is the water setting, Captain?', fx: function (S) { S.used.v2_set = 1; go(S, 'hal', 'v2_set'); } }]; } },
    v2_set: { st: 'hal', tele: true, text: 'SOUTH. PROBABLY. I CROSS THIS WATER, KEEPER. I DO NOT STUDY IT. ASK SOMEONE WHO HAS BEEN IN IT.' },

    // WREN'S LUCK: tied up and willing, or three people in a raft
    a2_afloat: { st: 'ada', route: function (S) { return S.a2.F.nell === 'ada' ? 'a2_afloat_hat' : 'a2_afloat_dry'; } },
    a2_afloat_hat: { st: 'ada', tele: true, text: "WREN'S LUCK, TIED UP AND STILL LEAKING. DRY CREW, ONE WET CHILD'S HAT, AND ONE GOOD ENGINE LEFT. WHAT DO YOU NEED?", choices: adaSearchChoices },
    a2_afloat_dry: { st: 'ada', tele: true, text: "WREN'S LUCK, TIED UP AND STILL LEAKING. DRY CREW, AND ONE GOOD ENGINE LEFT. WHAT DO YOU NEED?", choices: adaSearchChoices },
    a2_search: { st: 'ada', tele: true, text: 'ON ONE ENGINE, IN THAT? ...KIT IS ALREADY CASTING OFF. FLASH ME SOMETHING TO STEER BY.' },
    a2_raft: { st: 'ada', tele: true, spk: 'ada', who: 'raft', text: 'RAFT. THREE OF US. KIT HAS A BROKEN WRIST AND A FILTHY MOUTH, SO HE IS FINE. WE SEE YOUR LAMP WHEN IT FLASHES AND NOTHING ELSE. KEEP FLASHING. IT IS THE ONLY THING OUT HERE ON OUR SIDE.' },

    // THE WEAK BAND: Nell on the marker, or a yacht that followed the wrong lights
    n3_call: { st: 'nell', who: 'nell', text: "Hello? ...I'm on the post. The one with the red top. I climbed it. The boat went. I've still got the torch but it's going yellow. Is anyone there this time?",
      choices: function (S) { return S.used.n3 ? [] : [
        { t: "I'm here, Nell. The lifeboat is coming for you. Watch for my lamp.", fx: function (S) { S.used.n3 = 1; S.a2.nellPromise = true; go(S, 'nell', 'n3_ok'); } },
        { t: 'Nell, hold on a little longer. There are other people in the water.', fx: function (S) { S.used.n3 = 1; go(S, 'nell', 'n3_wait'); } }
      ]; } },
    n3_ok: { st: 'nell', who: 'nell', text: "Okay. I'll watch. Don't go away again." },
    n3_wait: { st: 'nell', who: 'nell', text: "...Okay. I'm good at holding on. I've been doing it all night." },
    y_call: { st: 'nell', tele: true, spk: 'unknown', who: 'petrel', text: 'YACHT PETREL TO THE LIGHTHOUSE. WE WERE FOLLOWING THE FERRY IN AND YOUR LIGHT WENT AWAY. THERE IS A NOISE AHEAD OF US. A SORT OF ROARING. IS THAT NORMAL?',
      choices: function (S) { return S.a2.petrel ? [] : [
        { t: 'Petrel, turn round now. Steer for the flashing light and nothing else.', fx: function (S) { S.a2.petrel = 'warned'; go(S, 'nell', 'y_turn'); } },
        { t: 'Petrel, stop where you are. The lifeboat will come to you.', fx: function (S) { S.a2.petrel = 'stopped'; go(S, 'nell', 'y_stop'); } }
      ]; } },
    y_turn: { st: 'nell', tele: true, spk: 'unknown', who: 'petrel', text: 'TURNING. OH. OH, WE SEE IT NOW. STEERING FOR THE FLASH. THANK YOU. SORRY.' },
    y_stop: { st: 'nell', tele: true, spk: 'unknown', who: 'petrel', text: 'STOPPED. THE ANCHOR IS DRAGGING. PLEASE BE QUICK.' }
  };
  for (var k2 in N2) { if (N2[k2].tele && typeof N2[k2].text === 'string' && !N2[k2].say) N2[k2].say = sayOf(N2[k2].text); N[k2] = N2[k2]; }

  var E2 = {
    e2_raft_saved: "The lifeboat found the raft off the Gap at half past two. All three of them, and Kit swearing at a broken wrist the whole way in.",
    e2_raft_lost: "The raft from Wren's Luck came ashore on the noon tide. Nobody in it. I'll not write more than that.",
    e2_reef_off: "The lifeboat took thirty-one passengers off the Halcyon before the tide laid her over on the reef.",
    e2_hallam: "And two men walked out of her forward hold who would not have walked out by morning. Hallam and Dee. You asked the question nobody else asked.",
    e2_hold_dawn: "Two of her crew pumped behind a shut door until first light. They are alive. They are not speaking to their captain.",
    e2_nell_life: "The lifeboat took Nell off the south marker at three in the morning. She was blue, and furious, and she had kept her torch. She asked who sent the boat. I told her.",
    e2_mob_life: "Mr Okafor was pulled from the water south of the Gap, a mile from where he went in. He wants to know who knew to look there. A child knew.",
    e2_mob_ada: "Mr Okafor was hauled over the transom of a leaking trawler by a man called Kit. Wren's Luck went back out for a stranger. That is who you saved in the first half of the night.",
    e2_mob_lost: "They did not find Mr Okafor. The lifebuoy came ashore with its light still burning.",
    e2_petrel_safe: "A yacht called the Petrel followed your flashes round the reef and into harbour. Two young fools aboard. They have left a bottle on my step for you.",
    e2_petrel_reef: "A yacht called the Petrel went onto the north reef. Both her people climbed out onto it and were taken off at dawn. Alive. Embarrassed.",
    e2_t_true: "You had me write the truth down, all of it. It's a cold thing, the truth. It's the only thing in this book that will still be here in a hundred years.",
    e2_t_kind: "I've written kinder logs than this one. I never slept well after them. You will learn which you can live with.",
    e2_t_keeper: "You kept a captain honest and a skipper working, and it cost you. That's the job. I told you it was yours.",
    e2_t_onerun: "One boat. One run. It came home empty. Write that down and look at it.",
    e2_t_hallam: "Two men are alive because you stayed on a channel after the captain stopped talking. That is the whole of keeping a light."
  };
  for (var k3 in E2) E[k3] = E2[k3];
  var LOGS = { true: 'THE TRUE LOG', kind: 'THE KIND LOG', keeper: "THE KEEPER'S LOG", onerun: 'ONE RUN', hallam: 'HALLAM AND DEE' };

  function finalize2(S) {
    var A = S.a2, F = A.F, found = A.life === 'found', T = A.target, lampEnd = A.lampEnd || S.lamp;
    var lines = ['e_open'];
    // the trawler
    if (A.cases.raft) lines.push(found && T === 'raft' ? 'e2_raft_saved' : 'e2_raft_lost'); else lines.push('e_ada_' + F.ada);
    // the ferry
    lines.push('e_hal_' + F.hal);
    if (A.cases.reef) {
      if (found && T === 'reef') { lines[lines.length - 1] = 'e2_reef_off'; if (A.truth) lines.push('e2_hallam'); }
      else if (A.purser) lines.push('e2_hold_dawn');
    }
    // Nell
    if (A.cases.marker && found && T === 'marker') lines.push('e2_nell_life'); else lines.push('e_nell_' + F.nell);
    // the stranger
    var saved = 0, mobOut = null, petOut = null;
    if (A.cases.mob) { var mob = (found && T === 'mob') ? 'life' : (A.adaSearch && lampEnd === 'south') ? 'ada' : 'lost'; lines.push('e2_mob_' + mob); mobOut = mob; if (mob !== 'lost') saved++; }
    if (A.cases.petrel) { var pet = (found && T === 'petrel') || (A.petrel === 'warned' && lampEnd === 'north'); lines.push(pet ? 'e2_petrel_safe' : 'e2_petrel_reef'); petOut = pet ? 'safe' : 'reef'; if (pet) saved++; }
    var key;
    if (found && T === 'reef' && A.truth) key = 'hallam';
    else if (!found && !saved) key = 'onerun';
    else {
      var vT = !A.valeAsk || A.logVale === 'true', aMine = A.adaAsk && A.logAda === 'mine', aHers = A.adaAsk && A.logAda === 'hers';
      if (A.valeAsk && A.adaAsk && vT && aMine) key = 'keeper';
      else if (vT && !aHers) key = 'true';
      else key = 'kind';
    }
    lines.push('e2_t_' + key);
    S.over = true;
    S.final2 = { ada: F.ada, hal: F.hal, nell: F.nell, mob: mobOut, petrel: petOut, key: F.key, title: F.title, lamp: S.lamp, log: key, logTitle: LOGS[key], lines: lines, found: found, target: T };
    return S.final2;
  }

  /* Spoken replies carry a tone. Each character notices, and the captain keeps score.
     tone: 'calm' | 'urgent' | 'lie'.  Returns the character's reaction (text), or null. */
  var REACT = {
    tob: { calm: "Good. Keep that voice. It carries.", urgent: "Easy. Panic burns fuel too.", lie: "...That is not what I'm seeing from here, Keeper." },
    ada: { calm: "You sound steadier than I feel. I'll take it.", urgent: "Don't shout, Keeper. I've a crew for that.", lie: "I can see your lamp from here. Try that again." },
    hal: { calm: "A level voice. At last.", urgent: "Compose yourself, Keeper. I do not take bearings from a panic.", lie: "Do not lie to me. I can hear it before I can see it." },
    nell: { calm: "You sound like Grandad when he's pretending not to worry.", urgent: "You sound scared. Are you scared too?", lie: "...That's not true, is it." },
    life: { calm: "Good. Clear and short. Keep doing that.", urgent: "Breathe. Then tell me again.", lie: "I will know in ten minutes whether that was true." }
  };
  function tone(S, st, kind) {
    if (!REACT[st] || !REACT[st][kind]) return null;
    S.tones = S.tones || { calm: 0, urgent: 0, lie: 0 }; S.tones[kind] += 1;
    if (S.act !== 2 && st === 'hal' && !S.hal.done) {
      if (kind === 'calm' && S.hal.mode === 'holding') S.hal.holdUntil += 1;        // he gives a steady voice more time
      if (kind === 'lie') S.hal.trust -= 1;
    }
    return REACT[st][kind];
  }

  /* Every line with fixed wording: used by the voice generator and the audio preloader.
     tele = arrives by teleprinter until it has a voice file; act = which half of the night. */
  function allLines() {
    var out = [], k;
    for (k in N) if (N[k].text && typeof N[k].text === 'string') out.push({ id: k, st: N[k].spk && N[k].spk !== 'unknown' ? N[k].spk : N[k].st, text: N[k].text, tele: !!N[k].tele, act: N2[k] ? 2 : 1, say: N[k].say || null, who: N[k].who || null });
    for (k in E) out.push({ id: k, st: 'tob', text: E[k], tele: false, act: E2[k] ? 2 : 1 });
    return out;
  }

  var Story = {
    MAX_TX: MAX_TX, TIDE_TICK: TIDE_TICK, STATIONS: STATIONS, N: N, E: E, TITLES: TITLES,
    MAX2: MAX2, BAR_TICK: BAR_TICK, NELL_FROM: NELL_FROM, MOB_TICK: MOB_TICK, WHO: WHO, LOGS: LOGS, SIDE: SIDE, startAct2: startAct2, finalize2: finalize2, tone: tone, REACT: REACT,
    create: create, pending: pending, deliver: deliver, markHeard: markHeard,
    choices: choices, choose: choose, wait: wait, finalize: finalize, canStandDown: canStandDown,
    tideOpen: tideOpen, allLines: allLines, sayOf: sayOf
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Story;
  else root.Story = Story;
})(typeof window !== 'undefined' ? window : globalThis);
