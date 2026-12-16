/* Reconnect — PewPlay original. Mirrored-movement puzzle written from
   scratch: levels, graphics and sounds are generated in code.
   Zero-bar dawn HUD: mode top-left, big moves/keys/score board
   top-centre, red fullscreen + undo/hint/pause/sound top-right,
   swipe on the board and a ghost WAIT button on touch. */
(function () {
  'use strict';

  var W = 960, H = 720, DPR = 1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    if (typeof draw === 'function') draw(performance.now());
  }
  var MODES = {
    gentle:    { label: 'Gentle',        undo: Infinity, hints: Infinity, mult: 1 },
    classic:   { label: 'Classic',       undo: 5,        hints: 3,        mult: 1 },
    overdrive: { label: 'Overdrive ×1.5', undo: 2,       hints: 0,        mult: 1.5 }
  };
  var LEVELS = [
    { name: 'Lobby Link', patrols: [], map: [
      '###########',
      '#.........#',
      '#.B..#..S.#',
      '#....#....#',
      '#..##.##..#',
      '#.........#',
      '#....#....#',
      '#.........#',
      '###########'] },
    { name: 'Static Closet', patrols: [], map: [
      '###########',
      '#....#....#',
      '#.B..X..S.#',
      '#....#....#',
      '#.X.....X.#',
      '#....X....#',
      '#..##.##..#',
      '#.........#',
      '###########'] },
    { name: 'First Key', patrols: [], map: [
      '###########',
      '#.K..#....#',
      '#.B..#..S.#',
      '#.........#',
      '#.X..X..X.#',
      '#....#....#',
      '#..##.##..#',
      '#.........#',
      '###########'] },
    { name: 'Twin Keys', patrols: [], map: [
      '###########',
      '#.K..#....#',
      '#.B..#..S.#',
      '#....X..K.#',
      '#.X.....X.#',
      '#....#....#',
      '#..##.##..#',
      '#.........#',
      '###########'] },
    { name: 'Swap Shop', patrols: [], map: [
      '#############',
      '#.....#..W..#',
      '#.B...#...S.#',
      '#.....X.....#',
      '#.X...K...X.#',
      '#.....#.....#',
      '#..##.#.##..#',
      '#.W...X.....#',
      '#...........#',
      '#############'] },
    { name: 'Spark Patrol', patrols: [[[2,8],[3,8],[4,8],[5,8],[6,8],[7,8],[8,8],[9,8],[10,8]]], map: [
      '#############',
      '#.....#.....#',
      '#.B...#...S.#',
      '#.....X.....#',
      '#.X...K...X.#',
      '#.....#.....#',
      '#..##.#.##..#',
      '#.....X.....#',
      '#...........#',
      '#############'] },
    { name: 'Crossed Wires', patrols: [[[3,8],[4,8],[5,8],[6,8],[7,8],[8,8],[9,8]]], map: [
      '#############',
      '#.K...#.....#',
      '#.B...#...S.#',
      '#.....X..K..#',
      '#..X..W.....#',
      '#.....#..X..#',
      '#..##.#.##..#',
      '#.....X.....#',
      '#...........#',
      '#############'] },
    { name: 'Rooftop Relay', patrols: [
        [[2,8],[3,8],[4,8],[5,8],[6,8],[7,8],[8,8],[9,8],[10,8]],
        [[6,4],[6,5],[6,6],[6,7]]], map: [
      '#############',
      '#.K...#...W.#',
      '#.B...#...S.#',
      '#..X..X..X..#',
      '#.....K.....#',
      '#.##..#..##.#',
      '#..W..X..K..#',
      '#..X.....X..#',
      '#...........#',
      '#.....#.....#',
      '#############'] }
  ];
  var DIRS = { up: [0,-1], down: [0,1], left: [-1,0], right: [1,0], wait: [0,0] };
  var DIR_NAMES = { '0,-1': 'up ▲', '0,1': 'down ▼', '-1,0': 'left ◀', '1,0': 'right ▶', '0,0': 'wait ●' };

  function $(id) { return document.getElementById(id); }
  var canvas = $('game'), ctx = canvas.getContext('2d');
  var els = {
    start: $('start'), overlay: $('overlay'), banner: $('banner'),
    hudMode: $('hud-mode'), hudModeName: $('hud-mode-name'), hudModeSub: $('hud-mode-sub'),
    scoreboard: $('scoreboard'), btnWait: $('btn-wait'), btnFs: $('btn-fullscreen'),
    floor: $('stat-floor'), moves: $('stat-moves'), par: $('stat-par'),
    keys: $('stat-keys'), score: $('stat-score'), log: $('log'), record: $('record'),
    floors: $('floors'),
    ovTitle: $('ov-title'), ovName: $('ov-name'), ovText: $('ov-text'), ovStats: $('ov-stats'),
    ovMain: $('ov-main'), ovAlt: $('ov-alt'), ovMenu: $('ov-menu'),
    btnPlay: $('btn-play'), btnPause: $('btn-pause'), btnSound: $('btn-sound'),
    btnUndo: $('btn-undo'), btnHint: $('btn-hint')
  };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function store(k, v) { try { if (v === undefined) return localStorage.getItem('reconnect:' + k); localStorage.setItem('reconnect:' + k, v); } catch (e) { return null; } }
  var mode = MODES[store('mode')] ? store('mode') : 'classic';
  var muted = store('muted') === '1';
  function unlocked() { return Math.min(LEVELS.length, Math.max(1, parseInt(store('unlocked') || '1', 10) || 1)); }
  function best(m) { return parseInt(store('best-' + m) || '0', 10) || 0; }

  /* ---------- sound (WebAudio, from code) ---------- */
  var AC = null;
  function beep(f0, f1, dur, type, vol) {
    if (muted) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      var o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(vol || 0.1, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* no audio */ }
  }
  function zapSound() {
    if (muted) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      var len = AC.sampleRate * 0.3, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter();
      s.buffer = buf; f.type = 'highpass'; f.frequency.value = 900; g.gain.value = 0.2;
      s.connect(f); f.connect(g); g.connect(AC.destination); s.start();
    } catch (e) { /* no audio */ }
    beep(900, 120, 0.3, 'sawtooth', 0.08);
  }

  /* ---------- level model + BFS solver (par & hints) ---------- */
  function parseLevel(idx) {
    var L = LEVELS[idx], rows = L.map;
    var lv = { name: L.name, w: rows[0].length, h: rows.length, walls: {}, statics: {},
               keys: [], swaps: {}, patrols: L.patrols, bot: null, sig: null };
    for (var y = 0; y < lv.h; y++) for (var x = 0; x < lv.w; x++) {
      var c = rows[y][x], k = x + ',' + y;
      if (c === '#') lv.walls[k] = 1;
      else if (c === 'X') lv.statics[k] = 1;
      else if (c === 'K') lv.keys.push([x, y]);
      else if (c === 'W') lv.swaps[k] = 1;
      else if (c === 'B') lv.bot = [x, y];
      else if (c === 'S') lv.sig = [x, y];
    }
    return lv;
  }
  function patrolAt(path, t) {
    if (path.length === 1) return path[0];
    var per = 2 * (path.length - 1), i = ((t % per) + per) % per;
    return i < path.length ? path[i] : path[per - i];
  }
  function patrolPeriod(lv) {
    var per = 1;
    lv.patrols.forEach(function (p) {
      var pp = p.length > 1 ? 2 * (p.length - 1) : 1, a = per, b = pp;
      while (b) { var r = a % b; a = b; b = r; }
      per = per * pp / a;
    });
    return per;
  }
  /* One mirrored step. Returns null if both blocked, 'zap' on hazard,
     else {bot, sig, keysMask, swapped}. */
  function step(lv, bot, sig, mask, turn, dx, dy) {
    var nb = [bot[0] + dx, bot[1] + dy], ns = [sig[0] - dx, sig[1] - dy];
    if (lv.walls[nb[0] + ',' + nb[1]]) nb = bot;
    if (lv.walls[ns[0] + ',' + ns[1]]) ns = sig;
    if ((dx || dy) && nb === bot && ns === sig) return null;
    if (lv.statics[nb[0] + ',' + nb[1]] || lv.statics[ns[0] + ',' + ns[1]]) return 'zap';
    var swapped = false;
    if (lv.swaps[nb[0] + ',' + nb[1]] || lv.swaps[ns[0] + ',' + ns[1]]) {
      var tmp = nb; nb = ns; ns = tmp; swapped = true;
    }
    var nt = turn + 1;
    for (var i = 0; i < lv.patrols.length; i++) {
      var p = patrolAt(lv.patrols[i], nt);
      if ((p[0] === nb[0] && p[1] === nb[1]) || (p[0] === ns[0] && p[1] === ns[1])) return 'zap';
    }
    var nm = mask;
    lv.keys.forEach(function (k, j) {
      if ((k[0] === nb[0] && k[1] === nb[1]) || (k[0] === ns[0] && k[1] === ns[1])) nm |= (1 << j);
    });
    return { bot: nb, sig: ns, mask: nm, swapped: swapped };
  }
  function solve(lv, bot, sig, mask, turn) {
    var full = (1 << lv.keys.length) - 1, per = patrolPeriod(lv);
    function key(b, s, m, t) { return b[0] + ',' + b[1] + '|' + s[0] + ',' + s[1] + '|' + m + '|' + (lv.patrols.length ? t % per : 0); }
    var startK = key(bot, sig, mask, turn);
    var q = [{ bot: bot, sig: sig, mask: mask, turn: turn, first: null, d: 0 }];
    var seen = {}; seen[startK] = 1;
    var names = ['up', 'down', 'left', 'right', 'wait'];
    while (q.length) {
      var cur = q.shift();
      if (cur.bot[0] === cur.sig[0] && cur.bot[1] === cur.sig[1] && cur.mask === full)
        return { dist: cur.d, first: cur.first };
      for (var i = 0; i < names.length; i++) {
        var d = DIRS[names[i]];
        var r = step(lv, cur.bot, cur.sig, cur.mask, cur.turn, d[0], d[1]);
        if (!r || r === 'zap') continue;
        var k = key(r.bot, r.sig, r.mask, cur.turn + 1);
        if (seen[k]) continue;
        seen[k] = 1;
        q.push({ bot: r.bot, sig: r.sig, mask: r.mask, turn: cur.turn + 1,
                 first: cur.first || names[i], d: cur.d + 1 });
      }
    }
    return null;
  }
  var PARS = LEVELS.map(function (_, i) {
    var lv = parseLevel(i), s = solve(lv, lv.bot, lv.sig, 0, 0);
    return s ? s.dist : 0;
  });

  /* ---------- state ---------- */
  var S = null;
  function freshRun(floor) {
    return { floor: floor, score: 0, zaps: 0, totalMoves: 0, running: false, paused: false, over: false };
  }
  S = freshRun(0);
  var lv = parseLevel(0), bot = lv.bot.slice(), sig = lv.sig.slice();
  var mask = 0, moves = 0, turn = 0, history = [], undosLeft = 0, hintsLeft = 0;
  var anim = null, flash = 0, shake = 0, hintDir = null, hintUntil = 0;

  function log(msg) { els.log.textContent = msg; }
  var bannerTimer = null;
  function banner(msg) {
    els.banner.textContent = msg;
    els.banner.classList.remove('hidden');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { els.banner.classList.add('hidden'); }, 1600);
  }
  function keysGot() { var n = 0, m = mask; while (m) { n += m & 1; m >>= 1; } return n; }
  function hud() {
    els.floor.textContent = 'floor ' + (S.floor + 1) + '/' + LEVELS.length;
    els.moves.textContent = moves;
    els.par.textContent = 'par ' + PARS[S.floor];
    els.keys.textContent = '◆ ' + keysGot() + '/' + lv.keys.length;
    els.score.textContent = S.score;
    els.hudModeName.textContent = MODES[mode].label;
    els.hudModeSub.textContent = 'Floor ' + (S.floor + 1) + '/' + LEVELS.length + ' · ' + lv.name;
    els.btnUndo.disabled = !history.length || undosLeft <= 0;
    els.btnHint.disabled = hintsLeft <= 0;
  }
  function loadFloor(idx, keepScore) {
    S.floor = idx;
    lv = parseLevel(idx);
    bot = lv.bot.slice(); sig = lv.sig.slice();
    mask = 0; moves = 0; turn = 0; history = []; anim = null; hintDir = null;
    undosLeft = MODES[mode].undo; hintsLeft = MODES[mode].hints;
    if (!keepScore) { S.score = 0; S.zaps = 0; S.totalMoves = 0; }
    S.over = false; S.paused = false;
    hud(); draw(performance.now());
    log('Floor ' + (idx + 1) + ' — ' + lv.name + '. Par ' + PARS[idx] + ' moves.' +
        (lv.keys.length ? ' Collect ' + lv.keys.length + ' key' + (lv.keys.length > 1 ? 's' : '') + ' ◆, then meet.' : ' Meet on one square.'));
    banner('Floor ' + (idx + 1) + ' · ' + lv.name);
  }
  function showHud(on) {
    [els.hudMode, els.scoreboard, els.log, els.btnWait,
     els.btnUndo, els.btnHint, els.btnPause].forEach(function (el) {
      el.classList.toggle('hidden', !on);
    });
  }
  function startRun(floor) {
    S = freshRun(floor); S.running = true;
    els.start.classList.add('hidden');
    els.overlay.classList.add('hidden');
    showHud(true);
    loadFloor(floor, false);
  }

  function snapshot() {
    return { bot: bot.slice(), sig: sig.slice(), mask: mask, moves: moves, turn: turn };
  }
  function doMove(name) {
    if (!S.running || S.paused || S.over || anim) return false;
    var d = DIRS[name]; if (!d) return false;
    var r = step(lv, bot, sig, mask, turn, d[0], d[1]);
    if (!r) { beep(160, 120, 0.09, 'square', 0.06); log('Both blocked — that way changes nothing.'); return false; }
    history.push(snapshot());
    var fromBot = bot.slice(), fromSig = sig.slice(), fromMask = mask;
    moves++; turn++; S.totalMoves++; hintDir = null;
    if (r === 'zap') {
      S.zaps++; S.score = Math.max(0, S.score - 100);
      flash = 1; shake = reduced ? 0 : 1; zapSound();
      bot = lv.bot.slice(); sig = lv.sig.slice(); mask = 0; moves = 0; turn = 0; history = [];
      log('Zapped! Static got one of you. Floor reset, −100 points.');
      banner('✕ Zapped!');
      hud(); draw(performance.now());
      return true;
    }
    bot = r.bot; sig = r.sig;
    var gotKey = r.mask !== fromMask;
    mask = r.mask;
    if (!reduced) anim = { t0: performance.now(), dur: 140, fb: fromBot, fs: fromSig, tb: bot.slice(), ts: sig.slice() };
    if (r.swapped) { beep(520, 880, 0.14, 'sine', 0.1); log('Swap pad ⇄ — you exchanged places!'); }
    else if (gotKey) { beep(880, 1320, 0.14, 'sine', 0.11); log('Key ◆ collected (' + keysGot() + '/' + lv.keys.length + ').'); }
    else beep(330, 380, 0.06, 'sine', 0.05);
    hud();
    if (bot[0] === sig[0] && bot[1] === sig[1] && mask === (1 << lv.keys.length) - 1) floorClear();
    else if (bot[0] === sig[0] && bot[1] === sig[1]) log('Together — but ' + (lv.keys.length - keysGot()) + ' key(s) ◆ still missing.');
    draw(performance.now());
    return true;
  }
  function floorScore() {
    var over = Math.max(0, moves - PARS[S.floor]);
    return Math.round(Math.max(100, 1000 - 40 * over) * MODES[mode].mult);
  }
  function floorClear() {
    var gained = floorScore();
    S.score += gained;
    beep(660, 660, 0.12, 'sine', 0.11);
    setTimeout(function () { beep(880, 880, 0.12, 'sine', 0.11); }, 110);
    setTimeout(function () { beep(1320, 1320, 0.2, 'sine', 0.11); }, 220);
    var next = S.floor + 1;
    if (next < LEVELS.length && unlocked() < next + 1) store('unlocked', String(next + 1));
    store('continue', String(Math.min(next, LEVELS.length - 1)));
    hud();
    if (next >= LEVELS.length) { winRun(gained); return; }
    S.over = true;
    showPanel('Floor ' + (S.floor + 1) + ' reconnected!',
      'Bot and signal are one again on ' + lv.name + '. +' + gained + ' points' +
      (moves <= PARS[S.floor] ? ' — at or under par, beautiful.' : '.'),
      [['Moves', moves + ' (par ' + PARS[S.floor] + ')'], ['Score', S.score], ['Zaps', S.zaps]],
      'Next floor', function () { S.over = false; els.overlay.classList.add('hidden'); loadFloor(next, true); },
      'Replay floor', function () { S.over = false; els.overlay.classList.add('hidden'); S.score -= gained; loadFloor(S.floor, true); });
  }
  function winRun(gained) {
    S.over = true; S.running = false;
    var isBest = S.score > best(mode);
    if (isBest) store('best-' + mode, String(S.score));
    store('continue', '0');
    showPanel('Full signal!',
      'All eight floors reconnected — the tower hums again. +' + gained + ' on the rooftop.' +
      (isBest ? ' New best for ' + MODES[mode].label + '!' : ''),
      [['Final score', S.score], ['Total moves', S.totalMoves], ['Zaps', S.zaps],
       ['Best (' + MODES[mode].label + ')', best(mode)]],
      'Climb again', function () { startRun(0); },
      'Replay rooftop', function () { S.running = true; S.over = false; els.overlay.classList.add('hidden'); S.score -= gained; loadFloor(S.floor, true); });
  }
  function showPanel(title, text, stats, mainLabel, mainFn, altLabel, altFn) {
    els.ovTitle.textContent = 'Reconnect · ' + MODES[mode].label;
    els.ovName.textContent = title;
    els.ovText.textContent = text;
    els.ovStats.innerHTML = stats.map(function (s) {
      return '<dt>' + s[0] + '</dt><dd>' + s[1] + '</dd>';
    }).join('');
    els.ovMain.textContent = mainLabel;
    els.ovMain.onclick = mainFn;
    if (altLabel) { els.ovAlt.classList.remove('hidden'); els.ovAlt.textContent = altLabel; els.ovAlt.onclick = altFn; }
    else els.ovAlt.classList.add('hidden');
    els.overlay.classList.remove('hidden');
    els.ovMain.focus();
  }
  function pauseGame() {
    if (!S.running || S.over) return;
    S.paused = true;
    showPanel('Paused', 'The signal waits. Floor ' + (S.floor + 1) + ' — ' + lv.name + ', ' + moves + ' moves so far.',
      [['Score', S.score], ['Keys', keysGot() + '/' + lv.keys.length], ['Zaps', S.zaps]],
      'Resume', function () { S.paused = false; els.overlay.classList.add('hidden'); },
      'Restart floor', function () { S.paused = false; els.overlay.classList.add('hidden'); loadFloor(S.floor, true); });
  }
  function undo() {
    if (!S.running || S.paused || S.over || anim || !history.length || undosLeft <= 0) return false;
    var s = history.pop();
    bot = s.bot; sig = s.sig; mask = s.mask; moves = s.moves; turn = s.turn;
    if (undosLeft !== Infinity) undosLeft--;
    hintDir = null;
    beep(440, 300, 0.09, 'sine', 0.07);
    log('Undone. ' + (undosLeft === Infinity ? 'Endless undos in Gentle.' : undosLeft + ' undo(s) left on this floor.'));
    hud(); draw(performance.now());
    return true;
  }
  function hint() {
    if (!S.running || S.paused || S.over || hintsLeft <= 0) return false;
    var s = solve(lv, bot, sig, mask, turn);
    if (!s || !s.first) { log('No safe route from here — undo or restart the floor (R).'); return false; }
    if (hintsLeft !== Infinity) hintsLeft--;
    hintDir = s.first; hintUntil = performance.now() + 2600;
    beep(990, 990, 0.1, 'sine', 0.08);
    log('Hint: go ' + DIR_NAMES[DIRS[s.first].join(',')] + ' — ' + s.dist + ' move(s) from reconnecting.');
    hud(); draw(performance.now());
    return true;
  }

  /* ---------- drawing ---------- */
  function cellGeom() {
    /* board sits between the HUD rows and the log line, never under them */
    var portrait = W < 640;
    var top = portrait ? 168 : 122, bottom = 74;
    var availW = W - (portrait ? 32 : 64), availH = H - top - bottom;
    var cs = Math.max(18, Math.min(availW / lv.w, availH / lv.h));
    return { cs: cs, ox: (W - cs * lv.w) / 2, oy: top + Math.max(0, (availH - cs * lv.h) / 2) };
  }
  function draw(now) {
    var g = cellGeom(), cs = g.cs;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.save();
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    if (dark) { sky.addColorStop(0, '#2e221a'); sky.addColorStop(0.6, '#3d2c1e'); sky.addColorStop(1, '#4a3423'); }
    else { sky.addColorStop(0, '#fdeeda'); sky.addColorStop(0.55, '#fbe3c2'); sky.addColorStop(1, '#eebd84'); }
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    /* low dawn sun + dotted signal arcs, kept quiet behind the board */
    ctx.fillStyle = dark ? 'rgba(233,168,32,.16)' : 'rgba(233,168,32,.30)';
    ctx.beginPath(); ctx.arc(W * 0.86, H * 0.16, Math.min(W, H) * 0.13, 0, 7); ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(253,240,220,.14)' : 'rgba(217,111,78,.20)';
    ctx.lineWidth = 3; ctx.setLineDash([2, 10]); ctx.lineCap = 'round';
    [0.2, 0.28].forEach(function (k) {
      ctx.beginPath(); ctx.arc(W * 0.86, H * 0.16, Math.min(W, H) * k, Math.PI * 0.55, Math.PI * 1.25); ctx.stroke();
    });
    ctx.setLineDash([]);
    /* board tray */
    ctx.fillStyle = dark ? 'rgba(20,14,10,.35)' : 'rgba(255,250,240,.55)';
    roundRect(g.ox - 12, g.oy - 8, cs * lv.w + 24, cs * lv.h + 24, 16); ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(253,240,220,.16)' : 'rgba(61,44,30,.14)';
    ctx.lineWidth = 1.5;
    roundRect(g.ox - 12, g.oy - 8, cs * lv.w + 24, cs * lv.h + 24, 16); ctx.stroke();
    if (shake > 0) {
      ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 10 * shake);
      shake = Math.max(0, shake - 0.08);
    }
    var x, y;
    for (y = 0; y < lv.h; y++) for (x = 0; x < lv.w; x++) {
      var px = g.ox + x * cs, py = g.oy + y * cs, k = x + ',' + y;
      if (lv.walls[k]) {
        ctx.fillStyle = '#d96f4e';
        roundRect(px + 2, py + 2, cs - 4, cs - 4, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.fillRect(px + 6, py + 6, cs - 12, 4);
        ctx.fillStyle = '#fdf0dc';
        [[0.22,0.78],[0.78,0.78]].forEach(function (r) {
          ctx.beginPath(); ctx.arc(px + cs * r[0], py + cs * r[1], 2.6, 0, 7); ctx.fill();
        });
      } else {
        ctx.fillStyle = dark ? ((x + y) % 2 ? '#453322' : '#4e3a27') : ((x + y) % 2 ? '#f6e3c2' : '#fff8ec');
        roundRect(px + 2, py + 2, cs - 4, cs - 4, 7); ctx.fill();
      }
      if (lv.statics[k]) {
        ctx.save();
        ctx.beginPath(); roundRect(px + 2, py + 2, cs - 4, cs - 4, 7); ctx.clip();
        ctx.fillStyle = 'rgba(232,72,63,.22)'; ctx.fillRect(px, py, cs, cs);
        ctx.strokeStyle = 'rgba(232,72,63,.5)'; ctx.lineWidth = 5;
        for (var i = -1; i < 3; i++) {
          ctx.beginPath(); ctx.moveTo(px + i * cs * 0.5, py + cs); ctx.lineTo(px + i * cs * 0.5 + cs, py); ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = '#e8483f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        var m = cs * 0.3;
        ctx.beginPath();
        ctx.moveTo(px + m, py + m); ctx.lineTo(px + cs - m, py + cs - m);
        ctx.moveTo(px + cs - m, py + m); ctx.lineTo(px + m, py + cs - m);
        ctx.stroke();
      }
      if (lv.swaps[k]) {
        ctx.strokeStyle = '#159a8c'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * 0.36, 0, 7); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#159a8c'; ctx.font = '800 ' + Math.round(cs * 0.42) + 'px system-ui';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('⇄', px + cs / 2, py + cs / 2 + 1);
      }
    }
    lv.keys.forEach(function (kpos, j) {
      if (mask & (1 << j)) return;
      var cx = g.ox + (kpos[0] + 0.5) * cs, cy = g.oy + (kpos[1] + 0.5) * cs, r = cs * 0.3;
      var bob = reduced ? 0 : Math.sin(now / 320 + j) * 2;
      ctx.fillStyle = '#e9a820';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r + bob); ctx.lineTo(cx + r * 0.72, cy + bob);
      ctx.lineTo(cx, cy + r + bob); ctx.lineTo(cx - r * 0.72, cy + bob);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fdf0dc';
      ctx.beginPath(); ctx.arc(cx, cy + bob, r * 0.24, 0, 7); ctx.fill();
    });
    /* patrol sparks + next-step preview */
    lv.patrols.forEach(function (path) {
      var next = patrolAt(path, turn + 1);
      ctx.strokeStyle = 'rgba(217,111,78,.9)'; ctx.lineWidth = 3; ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(g.ox + (next[0] + 0.5) * cs, g.oy + (next[1] + 0.5) * cs, cs * 0.34, 0, 7);
      ctx.stroke(); ctx.setLineDash([]);
      var p = patrolAt(path, turn);
      var cx = g.ox + (p[0] + 0.5) * cs, cy = g.oy + (p[1] + 0.5) * cs, r = cs * 0.34;
      ctx.fillStyle = '#e9a820';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.85, cy + r * 0.75); ctx.lineTo(cx - r * 0.85, cy + r * 0.75);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3d2c1e'; ctx.font = '900 ' + Math.round(cs * 0.4) + 'px system-ui';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', cx, cy + r * 0.22);
    });
    /* hint arrow */
    if (hintDir && now < hintUntil) {
      var d = DIRS[hintDir];
      var hx = g.ox + (bot[0] + 0.5) * cs, hy = g.oy + (bot[1] + 0.5) * cs;
      ctx.strokeStyle = '#e9a820'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hy);
      ctx.lineTo(hx + d[0] * cs * 0.85, hy + d[1] * cs * 0.85); ctx.stroke();
      ctx.fillStyle = '#e9a820';
      ctx.beginPath();
      ctx.arc(hx + d[0] * cs * 0.95, hy + d[1] * cs * 0.95, 7, 0, 7); ctx.fill();
    }
    /* pieces (tweened) */
    var bp = bot, sp = sig;
    if (anim) {
      var t = Math.min(1, (now - anim.t0) / anim.dur);
      var e = 1 - Math.pow(1 - t, 2);
      bp = [anim.fb[0] + (anim.tb[0] - anim.fb[0]) * e, anim.fb[1] + (anim.tb[1] - anim.fb[1]) * e];
      sp = [anim.fs[0] + (anim.ts[0] - anim.fs[0]) * e, anim.fs[1] + (anim.ts[1] - anim.fs[1]) * e];
      if (t >= 1) anim = null;
    }
    drawSignal(g.ox + (sp[0] + 0.5) * cs, g.oy + (sp[1] + 0.5) * cs, cs, now);
    drawBot(g.ox + (bp[0] + 0.5) * cs, g.oy + (bp[1] + 0.5) * cs, cs, now);
    if (flash > 0) {
      ctx.fillStyle = 'rgba(232,72,63,' + (flash * 0.3) + ')';
      ctx.fillRect(0, 0, W, H);
      flash = Math.max(0, flash - 0.06);
    }
    ctx.restore();
    if (anim || flash > 0 || shake > 0 || (hintDir && now < hintUntil) || (!reduced && S.running && !S.paused))
      requestAnimationFrame(draw);
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawBot(cx, cy, cs, now) {
    var r = cs * 0.34;
    ctx.fillStyle = '#e8483f';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.7, cy + r * 0.45);
    ctx.lineTo(cx - r * 1.7, cy + r * 0.85);
    ctx.lineTo(cx - r * 0.65, cy + r * 0.95);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#159a8c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy - r * 1.45); ctx.stroke();
    ctx.fillStyle = '#e9a820';
    ctx.beginPath(); ctx.arc(cx, cy - r * 1.55, r * 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#159a8c';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#fdf0dc';
    ctx.beginPath(); ctx.arc(cx - r * 0.34, cy - r * 0.12, r * 0.13, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.34, cy - r * 0.12, r * 0.13, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fdf0dc'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy + r * 0.18, r * 0.38, 0.25, Math.PI - 0.25); ctx.stroke();
  }
  function drawSignal(cx, cy, cs, now) {
    var r = cs * 0.32;
    var pulse = reduced ? 0 : Math.sin(now / 280) * 2;
    ctx.strokeStyle = 'rgba(232,72,63,.45)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, r + 7 + pulse, -0.7, 0.7); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r + 7 + pulse, Math.PI - 0.7, Math.PI + 0.7); ctx.stroke();
    ctx.strokeStyle = '#e8483f'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
    ctx.fillStyle = '#e8483f';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.3, 0, 7); ctx.fill();
  }

  /* ---------- start screen ---------- */
  function refreshStart() {
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
      b.setAttribute('aria-pressed', b.getAttribute('data-mode') === mode ? 'true' : 'false');
    });
    var cont = Math.min(parseInt(store('continue') || '0', 10) || 0, LEVELS.length - 1);
    els.btnPlay.textContent = cont > 0 ? 'Continue — floor ' + (cont + 1) : 'Start climbing!';
    els.floors.innerHTML = '';
    LEVELS.forEach(function (L, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(i + 1); b.title = L.name;
      b.disabled = i >= unlocked();
      b.setAttribute('aria-label', 'Play floor ' + (i + 1) + ', ' + L.name + (b.disabled ? ' (locked)' : ''));
      b.addEventListener('click', function () { startRun(i); });
      els.floors.appendChild(b);
    });
    var b = best(mode);
    els.record.textContent = b > 0
      ? 'Best (' + MODES[mode].label + '): ' + b + ' points · floors unlocked: ' + unlocked() + '/' + LEVELS.length
      : 'Eight floors from Lobby Link to Rooftop Relay. Progress and best scores are saved on this device.';
  }
  document.querySelectorAll('[data-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      mode = btn.getAttribute('data-mode');
      store('mode', mode);
      refreshStart();
    });
  });
  els.btnPlay.addEventListener('click', function () {
    startRun(Math.min(parseInt(store('continue') || '0', 10) || 0, LEVELS.length - 1));
  });
  els.ovMenu.addEventListener('click', function () {
    S.running = false; S.paused = false; S.over = false;
    els.overlay.classList.add('hidden');
    showHud(false);
    els.banner.classList.add('hidden');
    els.start.classList.remove('hidden');
    refreshStart();
  });
  els.btnPause.addEventListener('click', pauseGame);
  els.btnUndo.addEventListener('click', undo);
  els.btnHint.addEventListener('click', hint);
  function refreshSound() {
    els.btnSound.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
    els.btnSound.setAttribute('aria-pressed', muted ? 'false' : 'true');
    var wave = els.btnSound.querySelector('.wave');
    if (wave) wave.style.opacity = muted ? '0.25' : '1';
  }
  els.btnSound.addEventListener('click', function () {
    muted = !muted; store('muted', muted ? '1' : '0'); refreshSound();
    if (!muted) beep(660, 880, 0.1, 'sine', 0.09);
  });
  els.btnWait.addEventListener('pointerdown', function (e) {
    e.preventDefault(); els.btnWait.classList.add('on'); doMove('wait');
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) {
    els.btnWait.addEventListener(t, function () { els.btnWait.classList.remove('on'); });
  });

  /* fullscreen: red button inside the game, also in the menu.
     Safari iPhone has no element fullscreen: button hidden.
     If the request is refused (iframe without allowfullscreen) it hides. */
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var el = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function syncFs() { els.btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) els.btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  els.btnFs.addEventListener('click', function () {
    els.btnFs.blur();
    var pr;
    try {
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else {
        var el = document.documentElement;
        pr = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      }
    } catch (err) { els.btnFs.classList.add('hidden'); return; }
    if (pr && pr.catch) pr.catch(function () { els.btnFs.classList.add('hidden'); });
  });

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'Escape' && fsElement()) return; // Esc exits fullscreen, no pause
    if (!els.start.classList.contains('hidden')) {
      if (k === 'Enter' || k === ' ') { e.preventDefault(); els.btnPlay.click(); }
      return;
    }
    if (!els.overlay.classList.contains('hidden')) {
      if (k === 'Escape' && S.paused) { S.paused = false; els.overlay.classList.add('hidden'); }
      return;
    }
    var map = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
                ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
    if (map[k]) { e.preventDefault(); doMove(map[k]); }
    else if (k === ' ') { e.preventDefault(); doMove('wait'); }
    else if (k === 'u' || k === 'U') undo();
    else if (k === 'h' || k === 'H') hint();
    else if (k === 'r' || k === 'R') { if (S.running && !S.over) loadFloor(S.floor, true); }
    else if (k === 'Escape' || k === 'p' || k === 'P') pauseGame();
    else if (k === 'm' || k === 'M') els.btnSound.click();
  });
  var touchStart = null;
  canvas.addEventListener('pointerdown', function (e) { touchStart = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', function (e) {
    if (!touchStart) return;
    var dx = e.clientX - touchStart[0], dy = e.clientY - touchStart[1];
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && S.running && !S.paused && !S.over) pauseGame();
  });

  window.addEventListener('resize', resize);
  window.addEventListener('pewplay-theme', function () { draw(performance.now()); });
  refreshSound();
  refreshStart();
  hud();
  resize();

  /* hooks for screenshots and headless tests */
  window.Reconnect = {
    pars: PARS,
    state: function () {
      return { floor: S.floor, mode: mode, bot: bot.slice(), sig: sig.slice(), mask: mask,
               moves: moves, turn: turn, score: S.score, zaps: S.zaps,
               running: S.running, paused: S.paused, over: S.over,
               undosLeft: undosLeft, hintsLeft: hintsLeft, keys: lv.keys.length };
    },
    move: doMove, undo: undo, hint: hint,
    start: startRun,
    solveFromHere: function () { return solve(lv, bot, sig, mask, turn); },
    arrange: function (kind) {
      if (kind === 'gentle') { mode = 'gentle'; startRun(0); doMove('down'); anim = null; doMove('right'); }
      else if (kind === 'overdrive') { mode = 'overdrive'; startRun(7); doMove('down'); }
      else { mode = 'classic'; startRun(5); doMove('down'); anim = null; doMove('right'); }
      anim = null; draw(performance.now());
    }
  };
})();
