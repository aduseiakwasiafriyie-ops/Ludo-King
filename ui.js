/* Rendering, input, animation, sound, persistence. Rules live in logic.js */
(function () {
  const { COLORS, START, SAFE, TRACK, HOME } = Ludo;
  const HEX = { red: '#e53935', green: '#43a047', yellow: '#fdd835', blue: '#1e88e5' };
  const YARD = { red: [0, 0], green: [0, 9], yellow: [9, 9], blue: [9, 0] };
  const $ = id => document.getElementById(id);
  const KEY = 'ludo-save';
  let S, settings = { types: { red: 'human', green: 'ai', yellow: '', blue: '' }, block: false };
  let busy = false, anim = null, muted = false;

  /* ---------- sound ---------- */
  let ac;
  function beep(f, d, type = 'sine', delay = 0, vol = .15) {
    if (muted) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d);
    } catch (e) {}
  }
  const sfx = {
    dice: () => [0, 1, 2, 3, 4].forEach(i => beep(200 + Math.random() * 300, .06, 'square', i * .07, .08)),
    move: () => beep(520, .07, 'triangle'),
    capture: () => [600, 450, 300, 200].forEach((f, i) => beep(f, .12, 'sawtooth', i * .08)),
    home: () => [660, 880].forEach((f, i) => beep(f, .15, 'triangle', i * .12)),
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, .22, 'triangle', i * .15)),
  };

  /* ---------- board ---------- */
  function buildBoard() {
    let h = `<image href="bg.jpg" width="15" height="15" preserveAspectRatio="xMidYMid slice"/>
      <rect width="15" height="15" fill="#fff" opacity=".4"/>`;
    COLORS.forEach(c => {
      const [r, x] = YARD[c];
      h += `<rect id="y-${c}" class="yard" x="${x}" y="${r}" width="6" height="6" fill="${HEX[c]}" opacity=".9"/>
        <rect x="${x + 1}" y="${r + 1}" width="4" height="4" rx=".6" fill="#fff" opacity=".85"/>`;
      for (let i = 0; i < 4; i++) h += `<circle cx="${x + 2 + (i % 2) * 2}" cy="${r + 2 + (i >> 1) * 2}" r=".5" fill="${HEX[c]}" opacity=".35"/>`;
    });
    const startOf = {}; COLORS.forEach(c => (startOf[START[c]] = c));
    TRACK.forEach(([r, c], i) => {
      h += `<rect x="${c}" y="${r}" width="1" height="1" fill="${startOf[i] ? HEX[startOf[i]] : '#fff'}" fill-opacity=".85" stroke="#333" stroke-width=".04"/>`;
      if (SAFE.has(i) && !startOf[i]) h += `<text x="${c + .5}" y="${r + .72}" font-size=".7" text-anchor="middle" fill="#555">★</text>`;
    });
    COLORS.forEach(c => HOME[c].forEach(([r, x]) =>
      (h += `<rect x="${x}" y="${r}" width="1" height="1" fill="${HEX[c]}" fill-opacity=".9" stroke="#333" stroke-width=".04"/>`)));
    h += `<polygon points="6,6 6,9 7.5,7.5" fill="${HEX.red}"/><polygon points="6,6 9,6 7.5,7.5" fill="${HEX.green}"/>
      <polygon points="9,6 9,9 7.5,7.5" fill="${HEX.yellow}"/><polygon points="6,9 9,9 7.5,7.5" fill="${HEX.blue}"/>
      <rect x="6" y="6" width="3" height="3" fill="none" stroke="#333" stroke-width=".05"/><g id="toks"></g>`;
    $('svg').innerHTML = h;
  }

  function xy(c, i, p) {
    if (p === -1) { const [r, x] = YARD[c]; return [x + 2 + (i % 2) * 2, r + 2 + (i >> 1) * 2]; }
    if (p <= 50) { const [r, x] = TRACK[(START[c] + p) % 52]; return [x + .5, r + .5]; }
    if (p < 56) { const [r, x] = HOME[c][p - 51]; return [x + .5, r + .5]; }
    const d = { red: [-.7, 0], green: [0, -.7], yellow: [.7, 0], blue: [0, .7] }[c], o = (i - 1.5) * .22;
    return [7.5 + d[0] + (d[0] ? 0 : o), 7.5 + d[1] + (d[1] ? 0 : o)];
  }

  const curType = () => S.players[S.turn].type;
  const name = c => c[0].toUpperCase() + c.slice(1);
  const face = d => String.fromCharCode(9855 + d);

  function render() {
    const cur = Ludo.cur(S);
    const groups = {};
    S.players.forEach(pl => S.tokens[pl.color].forEach((p, i) => {
      const q = anim && anim.c === pl.color && anim.i === i ? anim.p : p;
      const [x, y] = xy(pl.color, i, q);
      (groups[x + ',' + y] = groups[x + ',' + y] || []).push({ c: pl.color, i, x, y });
    }));
    const mv = !busy && !S.winner && curType() === 'human' && S.dice !== null ? Ludo.legal(S, S.dice) : [];
    let h = '';
    Object.values(groups).forEach(g => g.forEach((t, j) => {
      const n = g.length, dx = n > 1 ? (j - (n - 1) / 2) * .25 : 0, sc = n > 1 ? .8 : 1;
      const isMv = t.c === cur && mv.includes(t.i);
      h += `<g class="tok ${isMv ? 'mv' : ''}" data-i="${t.i}" transform="translate(${t.x + dx},${t.y}) scale(${sc})">
        ${isMv ? '<circle class="ring" r=".5"/>' : ''}<circle r=".38" fill="${HEX[t.c]}" stroke="#222" stroke-width=".07"/>
        <circle r=".17" fill="#fff" opacity=".55"/>${isMv ? '<circle r=".6" fill="#fff" opacity="0" style="pointer-events:all"/>' : ''}</g>`;
    }));
    $('toks').innerHTML = h;
    COLORS.forEach(c => { const y = $('y-' + c); if (y) y.classList.toggle('glow', c === cur && !S.winner); });
    const t = $('turn');
    t.textContent = S.winner ? name(S.winner) + ' wins!' : `${name(cur)}'s turn${curType() === 'ai' ? ' (bot)' : ''}`;
    t.style.background = HEX[cur]; t.style.color = cur === 'yellow' ? '#222' : '#fff';
    const d = $('dice');
    d.textContent = S.last ? face(S.last) : '⚀'; d.style.borderColor = HEX[cur];
    d.disabled = busy || S.dice !== null || !!S.winner || curType() !== 'human';
    $('hint').textContent = S.winner ? '' : curType() === 'ai' ? 'Bot is thinking…' :
      S.dice !== null ? (busy ? '' : 'Tap a glowing token to move') : 'Tap the die to roll';
    $('log').innerHTML = S.log.slice().reverse().slice(0, 30).map(l => `<div>${l}</div>`).join('');
  }

  /* ---------- turn flow ---------- */
  const save = () => localStorage.setItem(KEY, JSON.stringify({ S, settings, muted }));

  function next() {
    busy = false; render();
    if (S.winner) return win();
    if (curType() === 'ai') { busy = true; render(); setTimeout(() => rollDice(true), 600); }
  }

  function rollDice(force) {
    if ((busy && !force) || S.dice !== null || S.winner) return;
    busy = true; render(); sfx.dice();
    let t = 0; const d = $('dice');
    const iv = setInterval(() => {
      d.textContent = face(1 + (Math.random() * 6 | 0)); d.classList.add('shake');
      if (++t > 8) {
        clearInterval(iv); d.classList.remove('shake');
        S = Ludo.roll(S, 1 + (Math.random() * 6 | 0)); save();
        if (S.dice === null) { render(); setTimeout(next, 900); }
        else if (curType() === 'ai') { render(); setTimeout(() => doMove(Ludo.aiPick(S)), 700); }
        else { busy = false; render(); }
      }
    }, 70);
  }

  function doMove(i) {
    const c = Ludo.cur(S), from = S.tokens[c][i], to = from === -1 ? 0 : from + S.dice;
    busy = true; render();
    const steps = []; for (let p = from === -1 ? 0 : from + 1; p <= to; p++) steps.push(p);
    let k = 0;
    const iv = setInterval(() => {
      anim = { c, i, p: steps[k++] }; sfx.move(); render();
      if (k >= steps.length) {
        clearInterval(iv);
        setTimeout(() => {
          anim = null; S = Ludo.move(S, i);
          if (S.events.includes('capture')) sfx.capture();
          if (S.events.includes('home')) sfx.home();
          save(); setTimeout(next, 300);
        }, 150);
      }
    }, 170);
  }

  function win() {
    render(); sfx.win();
    $('winTxt').innerHTML = `🏆 ${name(S.winner)} wins!`;
    $('winTxt').style.color = HEX[S.winner]; $('win').hidden = false;
  }

  function startGame() {
    $('win').hidden = true; anim = null; busy = false;
    S = Ludo.newGame(settings.types, { block: settings.block });
    save(); next();
  }

  /* ---------- settings menu ---------- */
  function buildMenu() {
    $('rows').innerHTML = COLORS.map(c => `<div class="row"><i style="background:${HEX[c]}"></i><b>${c}</b>
      <select data-c="${c}"><option value="">None</option><option value="human">Human</option><option value="ai">Computer</option></select></div>`).join('');
    document.querySelectorAll('#rows select').forEach(s => (s.value = settings.types[s.dataset.c]));
    $('block').checked = settings.block; $('err').textContent = '';
  }
  const presets = {
    '2l': ['human', '', 'human', ''], '4l': ['human', 'human', 'human', 'human'],
    '1b': ['human', '', 'ai', ''], '3b': ['human', 'ai', 'ai', 'ai'],
  };

  $('menuBtn').onclick = () => { buildMenu(); $('menu').showModal(); };
  $('cancel').onclick = () => $('menu').close();
  document.querySelectorAll('.presets button').forEach(b => (b.onclick = () => {
    document.querySelectorAll('#rows select').forEach((s, i) => (s.value = presets[b.dataset.p][i]));
  }));
  $('start').onclick = () => {
    const types = {}; document.querySelectorAll('#rows select').forEach(s => (types[s.dataset.c] = s.value));
    if (Object.values(types).filter(Boolean).length < 2) return ($('err').textContent = 'Pick at least 2 players.');
    settings = { types, block: $('block').checked }; $('menu').close(); startGame();
  };
  $('again').onclick = startGame;
  $('dice').onclick = () => rollDice();
  $('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇' : '🔊'; save(); };
  $('svg').addEventListener('click', e => {
    const t = e.target.closest('.mv');
    if (t && !busy && S.dice !== null && curType() === 'human') doMove(+t.dataset.i);
  });

  /* ---------- init ---------- */
  buildBoard();
  try {
    const sv = JSON.parse(localStorage.getItem(KEY));
    if (sv && sv.S) { S = sv.S; settings = sv.settings; muted = !!sv.muted; }
  } catch (e) {}
  $('mute').textContent = muted ? '🔇' : '🔊';
  if (S) {
    if (S.winner) { render(); win(); }
    else if (S.dice !== null && curType() === 'ai') { busy = true; render(); setTimeout(() => doMove(Ludo.aiPick(S)), 600); }
    else if (S.dice !== null) render();
    else next();
  } else { S = Ludo.newGame(settings.types, {}); render(); buildMenu(); $('menu').showModal(); }
})();
