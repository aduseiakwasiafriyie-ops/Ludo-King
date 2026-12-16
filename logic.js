/* Ludo game logic: pure functions, no DOM. Exposes global `Ludo`.
   Token position p: -1 yard, 0..50 outer track (relative to own start),
   51..55 home column, 56 finished. */
(function (g) {
  const COLORS = ['red', 'green', 'yellow', 'blue'];
  const START = { red: 0, green: 13, yellow: 26, blue: 39 };
  const SAFE = new Set();
  COLORS.forEach(c => { SAFE.add(START[c]); SAFE.add((START[c] + 8) % 52); });

  // 52 outer cells as [row, col] on the 15x15 grid, clockwise from red start
  const TRACK = [], add = (r, c) => TRACK.push([r, c]);
  for (let c = 1; c <= 5; c++) add(6, c);
  for (let r = 5; r >= 0; r--) add(r, 6);
  add(0, 7); add(0, 8);
  for (let r = 1; r <= 5; r++) add(r, 8);
  for (let c = 9; c <= 14; c++) add(6, c);
  add(7, 14); add(8, 14);
  for (let c = 13; c >= 9; c--) add(8, c);
  for (let r = 9; r <= 14; r++) add(r, 8);
  add(14, 7); add(14, 6);
  for (let r = 13; r >= 9; r--) add(r, 6);
  for (let c = 5; c >= 0; c--) add(8, c);
  add(7, 0); add(6, 0);

  const HOME = {
    red: [1, 2, 3, 4, 5].map(c => [7, c]),
    green: [1, 2, 3, 4, 5].map(r => [r, 7]),
    yellow: [13, 12, 11, 10, 9].map(c => [7, c]),
    blue: [13, 12, 11, 10, 9].map(r => [r, 7]),
  };

  const clone = o => JSON.parse(JSON.stringify(o));
  const absCell = (c, p) => (p >= 0 && p <= 50 ? (START[c] + p) % 52 : null);
  const cur = s => s.players[s.turn].color;

  function newGame(types, rules) {
    const players = COLORS.filter(c => types[c]).map(c => ({ color: c, type: types[c] }));
    const tokens = {};
    players.forEach(p => (tokens[p.color] = [-1, -1, -1, -1]));
    return { players, tokens, turn: 0, dice: null, last: null, sixes: 0, winner: null,
             rules: Object.assign({ block: false }, rules), log: ['Game started'] };
  }

  function endTurn(n) { n.sixes = 0; n.dice = null; n.turn = (n.turn + 1) % n.players.length; }

  // an opponent "block" = 2+ tokens of one colour on the same track cell
  function blockedAt(s, color, cell) {
    return s.players.some(pl => pl.color !== color &&
      s.tokens[pl.color].filter(p => absCell(pl.color, p) === cell).length >= 2);
  }

  function canMove(s, i, d) {
    const c = cur(s), p = s.tokens[c][i];
    if (p === 56) return false;
    if (p === -1) return d === 6 && !(s.rules.block && blockedAt(s, c, START[c]));
    if (p + d > 56) return false; // exact roll needed to finish
    if (s.rules.block)
      for (let q = p + 1; q <= Math.min(p + d, 50); q++)
        if (blockedAt(s, c, absCell(c, q))) return false;
    return true;
  }
  const legal = (s, d) => [0, 1, 2, 3].filter(i => canMove(s, i, d));

  function roll(s, d) {
    const n = clone(s), c = cur(n);
    n.last = d; n.log.push(c + ' rolled ' + d);
    if (d === 6 && ++n.sixes >= 3) { n.log.push(c + ': three 6s, turn lost'); endTurn(n); return n; }
    n.dice = d;
    if (!legal(n, d).length) { n.log.push(c + ' has no move'); endTurn(n); }
    if (n.log.length > 40) n.log.splice(0, n.log.length - 40);
    return n;
  }

  function move(s, i) {
    const n = clone(s), c = cur(n), d = n.dice, from = n.tokens[c][i];
    const to = from === -1 ? 0 : from + d, ev = [];
    n.tokens[c][i] = to;
    if (from === -1) ev.push('enter');
    const cell = absCell(c, to);
    if (cell !== null && !SAFE.has(cell))
      n.players.forEach(pl => {
        if (pl.color === c) return;
        n.tokens[pl.color].forEach((p, k) => {
          if (absCell(pl.color, p) === cell) {
            n.tokens[pl.color][k] = -1; ev.push('capture');
            n.log.push(c + ' captured ' + pl.color);
          }
        });
      });
    if (to === 56) { ev.push('home'); n.log.push(c + ' got a token home'); }
    n.events = ev;
    if (n.tokens[c].every(p => p === 56)) { n.winner = c; n.dice = null; n.log.push(c + ' wins!'); return n; }
    if (d === 6) n.dice = null; else endTurn(n); // 6 = extra turn
    return n;
  }

  // capture > enter home > leave yard > advance furthest
  function aiPick(s) {
    const c = cur(s), d = s.dice; let best = -1, bs = -Infinity;
    legal(s, d).forEach(i => {
      const p = s.tokens[c][i], to = p === -1 ? 0 : p + d, cell = absCell(c, to);
      let sc = p;
      if (cell !== null && !SAFE.has(cell) &&
        s.players.some(o => o.color !== c && s.tokens[o.color].some(q => absCell(o.color, q) === cell))) sc += 1000;
      if (to === 56) sc += 800;
      if (p === -1) sc += 600;
      if (sc > bs) { bs = sc; best = i; }
    });
    return best;
  }

  g.Ludo = { COLORS, START, SAFE, TRACK, HOME, newGame, cur, legal, roll, move, aiPick };
})(window);
