// Secret Hitler odds after every game of each past tournament (the Avalon hist.js model, adapted): 7 teams, one player
// each per game; each game 3 teams are drawn at random for the Fascist side (2 Fascists and Hitler) and 4 are Liberal; the
// Fascists win with the rate across every SH game. A single game gives each winning team its points; a split game's parts
// are separate draws and a team scores by how many parts it won (the sheets' 1/3/5 rule, sh.json "gs"). Each team's actual
// points after a game come from its team tab ("tp", deductions included); anything else the sheet's totals add or take away
// comes off at the end. Ties on points are broken by game wins (a part counts as its fraction).
// usage: node sh_hist.js <archive/sh.json> <out hist.json> [sims]
const fs = require('fs');
const D = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const SIMS = +(process.argv[4] || 200000), SC = 60, sc = x => Math.round(x * SC), r3 = x => Math.round(x * 1000) / 1000, r4 = x => Math.round(x * 10000) / 10000;
const val = g => (g.val === null || g.val === undefined ? 1 : +g.val);
// the Fascist side's win rate across every counted game of every tournament
let all = 0, fw = 0;
for (const t of Object.values(D.tournaments)) for (const g of t.games) { if (g.bonus) continue; all += val(g); if (g.win === 'F') fw += val(g); }
const PF = r4(fw / all);
const out = { pF: PF, sims: SIMS, t: {} };

function simulate(N, basePts, baseWins, units, seed) {
  const pts = new Int32Array(N), wins = new Int32Array(N), cnt = new Int32Array(N), idx = Int32Array.from({ length: N }, (_, i) => i), pos = new Float64Array(N * N);
  const NF = 3; let s = seed >>> 0 || 1;
  const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const total = units.length ? SIMS : 1;
  for (let c = 0; c < total; c++) {
    pts.set(basePts); wins.set(baseWins);
    const draw = () => { for (let a = 0; a < NF; a++) { const j = a + Math.floor(rnd() * (N - a)); const x = idx[a]; idx[a] = idx[j]; idx[j] = x; } return rnd() < PF; };
    for (const u of units) {
      if (u.m === 1) {
        const fas = draw(), lo = fas ? 0 : NF, hi = fas ? NF : N;
        for (let k = lo; k < hi; k++) { pts[idx[k]] += u.p; wins[idx[k]] += u.w; }
      } else {
        cnt.fill(0);
        for (let q = 0; q < u.m; q++) { const fas = draw(), lo = fas ? 0 : NF, hi = fas ? NF : N; for (let k = lo; k < hi; k++) cnt[idx[k]]++; }
        for (let x = 0; x < N; x++) { pts[x] += u.table[cnt[x]]; wins[x] += u.wtable[cnt[x]]; }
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
  return Array.from(pos, v => r4(v / total));
}

for (const [id, t] of Object.entries(D.tournaments)) {
  if (!t.tp || !t.gs || t.complete === false) continue;
  const N = t.teams.length, games = t.games.filter(g => !g.bonus), steps = [];
  for (const g of games) {
    const b = String(g.g).split('.')[0], last = steps[steps.length - 1];
    if (last && last.g === b) last.rows.push(g); else steps.push({ g: b, rows: [g] });
  }
  if (steps.some(st => !t.tp[st.g] || !t.gs[st.g])) { console.log(id, 'skipped: a game has no points'); continue; }
  steps.forEach(st => {
    const m = st.rows.length, tbl = t.gs[st.g];
    st.pts = t.tp[st.g].slice(); st.wins = new Array(N).fill(0);
    st.rows.forEach(g => g.slots.forEach(s => { if (s.t !== null && s.t !== undefined && (s.r === 'L') === (g.win === 'L')) st.wins[s.t] += 1 / m; }));
    st.unit = m === 1 ? { m: 1, p: sc(tbl[0]), w: sc(1) } : { m, table: tbl.map(sc), wtable: tbl.map((_, c) => sc(c / m)) };
  });
  const sum = new Array(N).fill(0); steps.forEach(st => st.pts.forEach((p, i) => sum[i] += p));
  const ded = t.teams.map((tm, i) => tm.pts === null || tm.pts === undefined ? 0 : r3(tm.pts - sum[i]));
  const cp = new Array(N).fill(0), cw = new Array(N).fill(0), hist = [];
  for (let k = 0; k <= steps.length; k++) {
    if (k > 0) steps[k - 1].pts.forEach((p, i) => { cp[i] += p; cw[i] += steps[k - 1].wins[i]; });
    const last = k === steps.length, bp = cp.map((p, i) => p + (last ? ded[i] : 0));
    const pos = simulate(N, bp.map(sc), cw.map(sc), steps.slice(k).map(st => st.unit), 20261214 + k * 7919 + t.n);
    const p1 = [], p3 = [];
    for (let i = 0; i < N; i++) { p1.push(pos[i * N]); p3.push(r4(pos[i * N] + pos[i * N + 1] + pos[i * N + 2])); }
    hist.push([k ? steps[k - 1].g : 0, p1, p3, bp.map(r3), cw.map(r3)]);
  }
  out.t[id] = { hist, ded };
  console.log(id, 'steps', steps.length, 'final p1', hist[hist.length - 1][1].join(','), 'rest', ded.join(','));
}
fs.writeFileSync(process.argv[3], JSON.stringify(out));
