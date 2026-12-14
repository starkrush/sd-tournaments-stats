// Rebuilds each past tournament's odds after every game, with the live page's model
// (6 teams, 2 spy slots drawn at random each game, spies win with probability pEvil, ties broken by wins),
// using each tournament's own scoring as derived from its sheet.
// usage: node hist.js <tN.json> <out.json> [sims]
const fs = require('fs');
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const SIMS = +(process.argv[4] || 1000000), PE = +(process.argv[5] || 0.55), SC = 60, sc = x => Math.round(x * SC);
const N = d.np || 6, E = N === 8 ? 3 : 2;

// ---- group rows into games (bullet parts A/B/C form one game) ----
const groups = [];
for (const g of d.games) {
  if (!g.winner) continue;
  let last = groups[groups.length - 1];
  if (g.part && last && last.n === g.n) last.rows.push(g);
  else groups.push({ n: g.n, type: g.type, rows: [g] });
}
groups.sort((a, b) => a.n - b.n);

// ---- scoring, derived from the sheet ----
const mode = c => { let b = null, bn = -1; for (const [k, v] of c) if (v > bn) { b = k; bn = v; } return b; };
const single = {}, multi = {};
for (const gr of groups) {
  if (gr.rows.length === 1 && !gr.rows[0].part) {
    const g = gr.rows[0], ws = g.winner === 'Spies' ? 'spy' : 'res';
    const k = g.type + '|' + ws, m = single[k] || (single[k] = new Map());
    g.slots.forEach((s, t) => { if (g.sides[t] === ws && s.pts !== null) m.set(s.pts, (m.get(s.pts) || 0) + 1); });
  } else {
    const k = gr.type + '|' + gr.rows.length, m = multi[k] || (multi[k] = {});
    for (let t = 0; t < N; t++) {
      let c = 0, p = 0;
      for (const g of gr.rows) { const ws = g.winner === 'Spies' ? 'spy' : 'res'; if (g.sides[t] === ws) c++; p += g.slots[t].pts || 0; }
      const mm = m[c] || (m[c] = new Map()); mm.set(p, (mm.get(p) || 0) + 1);
    }
  }
}
const symmetric = Object.keys(single).every(k => {
  const [ty, sd] = k.split('|'), o = single[ty + '|' + (sd === 'res' ? 'spy' : 'res')];
  return !o || mode(o) === mode(single[k]);
});
const scoring = {};
for (const k in single) { const [ty, sd] = k.split('|'); (scoring[ty] = scoring[ty] || { type: ty })[sd] = mode(single[k]); }
for (const ty in scoring) {
  const s = scoring[ty];
  if (s.res === undefined) s.res = symmetric ? s.spy : null;
  if (s.spy === undefined) s.spy = symmetric ? s.res : null;
}
const KNOWN = { B: [0, 1, 3, 5], 'B+': [0, 2, 4, 7] };
for (const k in multi) {
  const [ty, m] = k.split('|'), M = +m, tbl = [0];
  for (let c = 1; c <= M; c++) tbl.push(multi[k][c] ? mode(multi[k][c]) : null);
  for (let c = 1; c <= M; c++) if (tbl[c] === null) tbl[c] = M === 3 && KNOWN[ty] ? KNOWN[ty][c] : (tbl[c - 1] + (tbl[1] || 0));
  scoring[ty + ' x' + M] = { type: ty, parts: M, table: tbl };
}
// a side never seen winning in an uneven-scoring tournament: scale by the tournament's res/spy ratio
for (const ty in scoring) {
  const s = scoring[ty];
  if (s.parts) continue;
  if (s.res === null || s.spy === null) {
    const r = scoring.R || {}, ratio = r.res && r.spy ? r.spy / r.res : 0.75;
    if (s.res === null) { s.res = Math.round(s.spy / ratio); s.guess = 'res'; }
    else { s.spy = Math.round(s.res * ratio); s.guess = 'spy'; }
  }
}

// ---- per game: actual points and win credit for each team ----
const steps = groups.map(gr => {
  const pts = new Array(N).fill(0), wins = new Array(N).fill(0), m = gr.rows.length;
  for (const g of gr.rows) {
    const ws = g.winner === 'Spies' ? 'spy' : 'res';
    g.slots.forEach((s, t) => { pts[t] += s.pts || 0; if (g.sides[t] === ws) wins[t] += 1 / m; });
  }
  let unit;
  if (m === 1 && !gr.rows[0].part) { const s = scoring[gr.type]; unit = { m: 1, res: sc(s.res), spy: sc(s.spy), wc: sc(1) }; }
  else { const s = scoring[gr.type + ' x' + m]; unit = { m, table: s.table.map(sc), wtable: s.table.map((_, c) => sc(c / m)) }; }
  return { n: gr.n, label: gr.rows.map(g => g.label).join('+'), type: gr.type, pts, wins, unit, winner: gr.rows.map(g => g.winner[0]).join('') };
});
const sumPts = new Array(N).fill(0); steps.forEach(s => s.pts.forEach((p, t) => sumPts[t] += p));
const ded = d.teams.map((t, i) => t.final === null ? 0 : Math.round((t.final - sumPts[i]) * 1000) / 1000);

// ---- simulation (the page's engine, with separate res and spy points for single games) ----
function simulate(basePts, baseWins, units, seed) {
  const pts = new Int32Array(N), wins = new Int32Array(N), idx = Int32Array.from({ length: N }, (_, i) => i), cnt = new Int32Array(N), pos = new Float64Array(N * N);
  let s = seed >>> 0 || 1;
  const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const draw = () => { for (let a = 0; a < E; a++) { const j = a + Math.floor(rnd() * (N - a)); const x = idx[a]; idx[a] = idx[j]; idx[j] = x; } return rnd() < PE; };
  const total = units.length ? SIMS : 1;
  for (let c = 0; c < total; c++) {
    pts.set(basePts); wins.set(baseWins);
    for (const u of units) {
      if (u.m === 1) {
        const ew = draw(), lo = ew ? 0 : E, hi = ew ? E : N, v = ew ? u.spy : u.res;
        for (let k = lo; k < hi; k++) { pts[idx[k]] += v; wins[idx[k]] += u.wc; }
      } else {
        cnt.fill(0);
        for (let q = 0; q < u.m; q++) { const ew = draw(), lo = ew ? 0 : E, hi = ew ? E : N; for (let k = lo; k < hi; k++) cnt[idx[k]]++; }
        for (let t = 0; t < N; t++) { pts[t] += u.table[cnt[t]]; wins[t] += u.wtable[cnt[t]]; }
      }
    }
    for (let x = 0; x < N; x++) {
      let ahead = 0, tied = 0;
      for (let y = 0; y < N; y++) {
        if (y === x) continue;
        if (pts[y] > pts[x] || (pts[y] === pts[x] && wins[y] > wins[x])) ahead++;
        else if (pts[y] === pts[x] && wins[y] === wins[x]) tied++;
      }
      for (let m = 0; m <= tied; m++) pos[x * N + ahead + m] += 1 / (tied + 1);
    }
  }
  return Array.from(pos, v => Math.round(v / total * 10000) / 10000);
}

const r3 = x => Math.round(x * 1000) / 1000, hist = [];
// team deductions whose game is known come off after that game; the rest after the last game
const timed = (d.teamDed || []).filter(x => x.game !== null && steps.some(s => s.n === x.game));
const rest = ded.slice(); timed.forEach(x => { rest[x.team] = r3(rest[x.team] - x.pts); });
const cp = new Array(N).fill(0), cw = new Array(N).fill(0);
for (let k = 0; k <= steps.length; k++) {
  if (k > 0) {
    steps[k - 1].pts.forEach((p, t) => { cp[t] += p; cw[t] += steps[k - 1].wins[t]; });
    timed.forEach(x => { if (x.game === steps[k - 1].n) cp[x.team] += x.pts; });
  }
  const last = k === steps.length;
  const bp = cp.map((p, t) => p + (last ? rest[t] : 0));
  const pos = simulate(bp.map(sc), cw.map(sc), steps.slice(k).map(s => s.unit), 20261206 + k);
  const p1 = [], p3 = [];
  for (let t = 0; t < N; t++) { p1.push(pos[t * N]); p3.push(r3(pos[t * N] + pos[t * N + 1] + pos[t * N + 2])); }
  hist.push({ g: k ? steps[k - 1].n : 0, k, pts: bp.map(r3), wins: cw.map(r3), p1, p3, pos });
}
const fin = hist[hist.length - 1];
const order = [...Array(N).keys()].sort((a, b) => fin.pos[b * N] - fin.pos[a * N]);
fs.writeFileSync(process.argv[3], JSON.stringify({
  n: d.n, np: N, symmetric, scoring, deductions: ded, timedDeductions: timed, untimedDeductions: rest, steps: steps.map(s => ({ n: s.n, label: s.label, type: s.type, winner: s.winner, pts: s.pts, wins: s.wins.map(r3) })),
  hist, winner: order[0], pEvil: PE, sims: SIMS
}));
console.log('T' + d.n, 'games', steps.length, 'winner', d.teams[order[0]].name, 'ded', ded.join(','), 'sym', symmetric);
