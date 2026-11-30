/* MARROW LIGHT - story graph and rules. Pure logic, no DOM (also runs under node for tests). */
(function (root) {
  'use strict';

  var MAX_TX = 9;        // transmissions the generator can carry
  var TIDE_TICK = 5;     // South Gap is passable while tick <= TIDE_TICK
  var ADA_PATIENCE = 3;  // unanswered, Wren's Luck turns north on her own at this tick
  var HAL_PATIENCE = 4;  // unanswered, Halcyon starts in on her own at this tick

  var STATIONS = {
    nell: { freq: 11, width: 1.8, label: 'NELL', who: 'UNKNOWN SIGNAL', khz: 2044 },
    tob:  { freq: 30, width: 3.2, label: 'SHORE', who: 'TOBIAS · SHORE STATION', khz: 2120 },
    ada:  { freq: 58, width: 3.2, label: 'WREN', who: "ADA QUILL · TRAWLER WREN'S LUCK", khz: 2232 },
    hal:  { freq: 84, width: 3.2, label: 'HALCYON', who: 'CAPT. IDRIS VALE · FERRY HALCYON', khz: 2336 }
  };

  function create() {
    return {
      tick: 0, lamp: 'north', over: false, final: null,
      at: { tob: 't_intro', ada: 'a_call', hal: 'h_call', nell: 'n_call' },
      heard: { tob: false, ada: false, hal: false, nell: false },
      delay: { tob: 0, ada: 0, hal: 0, nell: 0 },
      readyTick: { tob: 0, ada: 0, hal: 0, nell: 0 },
      met: { tob: false, ada: false, hal: false, nell: false },
      used: {},
      ada: { route: null, done: null, rescue: false },
      hal: { mode: 'waiting', trust: 0, done: null, arrive: 99, shortUntil: 99, escort: false, holdUntil: 99 },
      nell: { found: false, done: null, lampPromise: false },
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
    t_intro: { st: 'tob', text: "Marrow Light, this is the shore station. Tobias. You're the relief keeper? Good. Listen. My leg is broken and that generator is dying, so tonight it's you. There are boats out in this. Turn the dial until you find them. The lamp only holds one approach at a time, north or south. And every time you key that microphone, the generator gets weaker. Spend your words like matches.", auto: 't_menu' },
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
    n_lamp: { st: 'nell', text: "I can see them! I can see all of them. Okay. Okay. I can do this. Don't move it. Promise?" }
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
    e_t_all: "All hands home. I've kept this light forty years and written that maybe twice. Stay on, Keeper. The job's yours.",
    e_t_breathing: "Not tidy. But everyone's breathing, and on this coast that counts as a good night.",
    e_t_wren: "Some nights the sea takes its share. That doesn't make it your fault. It doesn't make it not.",
    e_t_promise: "A promise on the radio is still a promise. Remember that, next storm.",
    e_t_reef: "A ship on the reef and nobody drowned. I've seen worse nights. Not many.",
    e_t_fourth: "Next time, turn the dial all the way. Both ends. There's always somebody quieter than the ones shouting."
  };
  var TITLES = {
    all: 'ALL HANDS HOME', breathing: 'EVERYONE BREATHING', wren: "WREN'S LUCK",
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
    if (n.text == null) { markHeard(S, st); return pending(S, st); }
    return { id: id, text: n.text, fresh: true };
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
    S.tick += 1; afterTick(S); return true;
  }

  function choices(S, st) {
    if (S.over || !S.heard[st]) return [];
    var n = N[S.at[st]];
    if (!n.choices) return [];
    return n.choices(S);
  }

  function choose(S, st, i) {
    var c = choices(S, st)[i];
    if (!c || S.over) return false;
    S.tick += 1;
    c.fx(S);
    afterTick(S);
    return true;
  }

  function halArrive(S) {
    if (S.lamp === 'north') { S.hal.done = 'home'; ev(S, "Halcyon's lights swing into the North Channel. She is in.", 'good'); }
    else { S.hal.done = 'aground'; ev(S, "A ship's horn, long and wrong, from the north reef.", 'bad'); }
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
    if (!S.ada.route && !S.ada.done && S.tick >= ADA_PATIENCE) {
      S.ada.route = 'north'; go(S, 'ada', 'a_gone_north');
      ev(S, "Wren's Luck cannot wait any longer. She is turning north on her own.", 'warn');
    }
    if (!S.tideAnnounced && S.tick === TIDE_TICK) { ev(S, 'The tide is dropping. The South Gap will not be open much longer.', 'warn'); }
    if (!S.tideAnnounced && S.tick > TIDE_TICK) { S.tideAnnounced = true; ev(S, 'Low water. The South Gap is closed.', 'warn'); }
    if (S.tick >= MAX_TX) { S.over = true; }
  }

  function canStandDown(S) { return !S.over && !!S.ada.done && !!S.hal.done; }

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
      if (S.nell.found) n = (S.lamp === 'south') ? 'beach' : 'marker';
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
    S.final = {
      ada: a, hal: h, nell: n, key: key, title: TITLES[key], lamp: S.lamp,
      lines: ['e_open', 'e_ada_' + a, 'e_hal_' + h, 'e_nell_' + n,
        { all: 'e_t_all', breathing: 'e_t_breathing', wren: 'e_t_wren', promise: 'e_t_promise', reef: 'e_t_reef', fourth: 'e_t_fourth' }[key]]
    };
    return S.final;
  }

  /* Every voiced line: used by the voice generator and the audio preloader. */
  function allLines() {
    var out = [], k;
    for (k in N) if (N[k].text) out.push({ id: k, st: N[k].st, text: N[k].text });
    for (k in E) out.push({ id: k, st: 'tob', text: E[k] });
    return out;
  }

  var Story = {
    MAX_TX: MAX_TX, TIDE_TICK: TIDE_TICK, STATIONS: STATIONS, N: N, E: E, TITLES: TITLES,
    create: create, pending: pending, deliver: deliver, markHeard: markHeard,
    choices: choices, choose: choose, wait: wait, finalize: finalize, canStandDown: canStandDown,
    tideOpen: tideOpen, allLines: allLines
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Story;
  else root.Story = Story;
})(typeof window !== 'undefined' ? window : globalThis);
