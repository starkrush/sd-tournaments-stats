// Runs the page's own simulation engine on the sheet's state and prints the odds snapshot for the history.
const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const st = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const eng = html.slice(html.indexOf('// ENGINE START'), html.indexOf('// ENGINE END'));
const createSim = new Function(eng + '; return createSim;')();
const SC = 60, sc = x => Math.round(x * SC);
const PTS = { A: 4, 'A+': 5, C: 4, D: 3, 'D+': 4, N: 2, R: 3, S: 5, 'S+': 6, V: 4, 'V+': 5 };
const BUL = { B: { tbl: [1, 3, 5], wth: [0, 1, 2] }, 'B+': { tbl: [2, 4, 7], wth: [1, 2, 3] } };
const AV = '24 A,25A B,25B B,25C B,26 S,27 R,28 A,29 V,30A B,30B B,30C B,31 R,32 S,33 R,34 A,35 S,36A B,36B B,36C B,37 R,38 A+,39 R,40 S,41 D+,42 V,43 R,44 R,45 C,46A B+,46B B+,46C B+,47 V+,48 S+,49 S+'
  .split(',').map(x => x.split(' '));
const played = new Set(st.played), units = [], rounds = {};
for (const [lab, ty] of AV) {
  if (played.has(lab)) continue;
  if (BUL[ty]) { const k = lab.replace(/[A-C]$/, ''); (rounds[k] = rounds[k] || { ty, m: 0 }).m++; }
  else units.push({ m: 1, table: [0, sc(PTS[ty])], wc: sc(1) });
}
for (const k in rounds) {
  const r = rounds[k], b = BUL[r.ty];
  if (r.m !== 3) throw new Error('bullet round ' + k + ' is part played');
  units.push({ m: 3, table: [0, ...b.tbl].map(sc), wtable: [0, ...b.wth].map(x => sc(x / 3)), wc: 0, k0: null });
}
const n = 6, sim = createSim({ n, evil: 2, pEvil: 0.578, seed: 20261206, units,
  basePts: st.teams.map(t => sc(t.pts)), baseWins: st.teams.map(t => sc(t.wins)) });
const total = units.length ? 1000000 : 1;
while (sim.done < total) sim.run(Math.min(20000, total - sim.done));
const pos = sim.result().pos, r4 = x => Math.round(x * 10000) / 10000;
const p1 = [], p3 = [];
for (let t = 0; t < 6; t++) { p1.push(r4(pos[t * 6])); p3.push(r4(pos[t * 6] + pos[t * 6 + 1] + pos[t * 6 + 2])); }
console.log(JSON.stringify({ g: st.lastDone, pts: st.teams.map(t => Math.round(t.pts * 1000) / 1000), wins: st.teams.map(t => Math.round(t.wins * 1000) / 1000), p1, p3,
  pos: Array.from(pos, r4), at: Date.now(), left: AV.filter(([l]) => !played.has(l)).length }));
