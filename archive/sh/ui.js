/* Secret Hitler views for the tournament page (the gear menu's game switch: Avalon / Secret Hitler / Both).
   Built into sh.js by archive/assemble.py with the data from archive/sh.json (window.__SHDATA), and loaded by the page only
   when the switch leaves Avalon. The page hands over its helpers and state in init(K) (SHK in archive/addon.html).
   Data shape (archive/sh.json): tournaments { "sh16": { n, title, sheet, dates, org, complete, teams [{ name, color, place, pts,
   wins, ded, roster [names] }], winner, mvp, darkHorse, games [{ g, mode, val, pts, win "L"|"F", method, slots [{ p, t, r "L"|"F"|"H",
   coach }] }], hist } }, players { name: { old [], score, ... } }, modes { code: { name } }, cross { SH name: Avalon name }.
   Names in the games are the current global names. A split game's parts carry val, the fraction of a game each part is worth. */
(function () {
  var D = window.__SHDATA || { tournaments: {} }, K = null, T = D.tournaments || {}, CROSS = D.cross || {}, PL = D.players || {}, MODES = D.modes || {};
  var IDS = Object.keys(T).sort(function (a, b) { return T[b].n - T[a].n; });
  IDS.forEach(function (id) { T[id].id = id; });
  var ROLE = { L: 'Liberal', F: 'Fascist', H: 'Hitler' };
  var st = document.createElement('style');
  st.textContent = '#arch .shr { display: inline-block; min-width: 1.6em; padding: 0 5px; border-radius: 6px; font-size: 12px; font-weight: 700; text-align: center; line-height: 1.6; vertical-align: 1px; }' +
    '#arch .shr.L { background: color-mix(in srgb, #2f7fd0 22%, transparent); color: color-mix(in srgb, #2f7fd0 70%, var(--ink)); }' +
    '#arch .shr.F { background: color-mix(in srgb, #d0452f 22%, transparent); color: color-mix(in srgb, #d0452f 70%, var(--ink)); }' +
    '#arch .shr.H { background: color-mix(in srgb, #7a1010 40%, transparent); color: color-mix(in srgb, #b01818 60%, var(--ink)); }' +
    '#arch td.lib { color: color-mix(in srgb, #2f7fd0 75%, var(--ink)); font-weight: 600; } #arch td.fas { color: color-mix(in srgb, #d0452f 75%, var(--ink)); font-weight: 600; }' +
    '#arch .shg-h { margin: 22px 0 6px; font-size: 13px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }' +
    '#arch .sh-split { font-size: 12px; color: var(--muted); }';
  document.head.appendChild(st);

  function esc(s) { return K.esc(s); } function num(x) { return K.num(x); } function pc(x) { return K.pc(x); } function sw(c) { return K.sw(c); }
  function both() { return K.game() === 'both'; }
  function lc(s) { return String(s || '').toLowerCase(); }
  function wl(a) { return a && a[0] ? num(a[1]) + '–' + num(a[0] - a[1]) : '<span class="sub">–</span>'; }
  function wr(a) { return a && a[0] ? pc(a[1] / a[0]) : ''; }
  function rb(r) { return '<span class="shr ' + esc(r) + '" title="' + esc(ROLE[r] || r) + '">' + esc(r) + '</span>'; }
  function modeName(c) {
    c = String(c || ''); if (MODES[c] && MODES[c].name) return MODES[c].name;
    var b = c.replace(/(-S|\+)+$/i, ''), sfx = c.slice(b.length);
    return MODES[b] && MODES[b].name ? MODES[b].name + (sfx ? ' ' + sfx.replace('-S', 'speed').replace('+', '+') : '') : c;
  }
  function baseG(g) { return String(g).split('.')[0]; }
  /* winner may be one team index, or a list when teams tied for 1st (SH #1) */
  function isWin(t, i) { return t.complete !== false && (Array.isArray(t.winner) ? t.winner.indexOf(i) >= 0 : t.winner === i); }
  /* team colours: the sheets have none, so a fixed palette by team order */
  var PAL = ['#E6194B', '#3CB44B', '#4363D8', '#F58231', '#911EB4', '#42D4F4', '#F032E6', '#9A6324', '#808000', '#469990'];
  function tcol(t, i) { var c = t.teams[i] && t.teams[i].color; return /^#[0-9A-Fa-f]{6}$/.test(c || '') ? c : PAL[i % PAL.length]; }
  /* bonus games (#10's BD) are shown but left out of every count, as the global sheet does */
  function counted(g) { return !g.bonus; }
  /* points a winning player's part scored: pts is per part (null where the sheet's game rows have none) */
  function gpts(g) { return g.pts || 0; }
  function won(s, g) { return (s.r === 'L') === (g.win === 'L'); }
  function val(g) { return g.val === null || g.val === undefined ? 1 : +g.val; }
  function tlab(id) { return 'SH #' + String(id).slice(2); }

  /* ---- names: in Both mode an SH player is shown under their Avalon name when the owner matched them (sh.json "cross");
     an SH-only name that is also someone else's Avalon name gets " (SH)" so the two never merge by accident ---- */
  var AVN = null;
  function avNames() { if (!AVN) { AVN = {}; var k = K.known(); Object.keys(k).forEach(function (x) { AVN[x] = k[x]; }); } return AVN; }
  var CROSSL = {}; Object.keys(CROSS).forEach(function (s) { CROSSL[lc(s)] = CROSS[s]; });
  function uni(n) { if (!both()) return n; var c = CROSSL[lc(n)]; if (c) return avNames()[lc(c)] || c; return avNames()[lc(n)] ? n + ' (SH)' : n; }
  /* a profile key back to the SH name(s) it covers */
  function shOf(key) {
    if (!key) return null; var k = lc(key), hit = null;
    allP().forEach(function (p) { if (lc(uni(p.name)) === k) hit = p.name; });
    return hit;
  }
  /* "a / b" (shared MVPs): each name a profile link when they played, as written otherwise */
  function plList(s) { return String(s || '').split(/\s*\/\s*/).filter(Boolean).map(function (n) { return pOf(n) ? plF(pOf(n).name) : esc(n); }).join(' / '); }
  /* a renamed player with the name(s) they played under before, for places that quote the sheets (MVPs, fantasy, draft) */
  function plF(n) { var o = (PL[n] && PL[n].old || []).filter(function (a) { return lc(a) !== lc(n); }); return pl(n) + (o.length ? ' <span class="sub">(formerly ' + esc(o.join(', ')) + ')</span>' : ''); }
  function pl(n, label) { var c = PLC && PLC[lc(n)]; return n ? '<button type="button" class="pl' + (c ? ' tc" style="--tc:' + c : '') + '" data-pl="' + esc(uni(n)) + '">' + esc(label || n) + '</button>' : ''; }

  /* ---- per-player totals from every game, computed once ---- */
  var AP = null, APM = null;
  function allP() {
    if (AP) return AP; APM = {}; AP = [];
    function P(n) { var k = lc(n); if (!APM[k]) { APM[k] = { name: n, gp: 0, w: 0, pts: 0, roles: {}, modes: {}, byT: {}, coach: [0, 0], titles: [], places: [] }; AP.push(APM[k]); } return APM[k]; }
    IDS.slice().reverse().forEach(function (id) {
      var t = T[id], team = {};
      t.teams.forEach(function (tm, i) { (tm.roster || []).forEach(function (r) { team[lc(r)] = i; }); });
      t.games.forEach(function (g) {
        var v = val(g); if (!counted(g)) return;
        g.slots.forEach(function (s) {
          if (!s.p) return; var p = P(s.p), w = won(s, g), m = p.byT[id];
          if (!m) m = p.byT[id] = { team: team[lc(s.p)] !== undefined ? team[lc(s.p)] : s.t, gp: 0, w: 0, pts: 0, games: [] };
          p.gp += v; m.gp += v; if (w) { p.w += v; m.w += v; }
          var pt = w ? gpts(g) : 0; p.pts += pt; m.pts += pt;
          var r = p.roles[s.r] = p.roles[s.r] || [0, 0]; r[0] += v; if (w) r[1] += v;
          var md = p.modes[g.mode] = p.modes[g.mode] || [0, 0]; md[0] += v; if (w) md[1] += v;
          m.games.push({ g: g, s: s });
          if (s.coach) String(s.coach).split(/\s*[\/&]\s*/).forEach(function (c) { if (!c) return; var q = P(c); q.coach[0] += v; if (w) q.coach[1] += v; });
        });
      });
      AP.forEach(function (p) {
        var m = p.byT[id]; if (!m) return; var tm = t.teams[m.team];
        if (tm && tm.place) p.places.push(tm.place);
        if (isWin(t, m.team)) p.titles.push(id);
      });
    });
    AP.forEach(function (p) {
      var sp = PL[p.name]; p.score = sp && typeof sp.score === 'number' ? sp.score : p.pts;
      Object.keys(p.byT).forEach(function (id) { var b = sp && sp.byT && sp.byT[id]; if (b && typeof b.score === 'number') p.byT[id].pts = b.score; });
      p.nt = Object.keys(p.byT).length; p.avgPlace = p.places.length ? p.places.reduce(function (a, b) { return a + b; }, 0) / p.places.length : null;
    });
    return AP;
  }
  function pOf(n) { allP(); return APM[lc(n)] || null; }

  /* ---- one tournament's team and player numbers ---- */
  function tcalc(t) {
    var teams = t.teams.map(function () { return { gp: 0, w: 0, roles: {} }; }), ps = {}, modes = {}, meth = {}, lib = [0, 0];
    t.games.forEach(function (g) {
      if (!counted(g)) return;
      var v = val(g), md = modes[g.mode] = modes[g.mode] || [0, 0]; md[0] += v; if (g.win === 'L') md[1] += v;
      lib[0] += v; if (g.win === 'L') lib[1] += v;
      if (g.method) meth[g.method] = (meth[g.method] || 0) + v;
      g.slots.forEach(function (s) {
        var w = won(s, g), x = teams[s.t]; if (!x) return;
        x.gp += v; if (w) x.w += v; var r = x.roles[s.r] = x.roles[s.r] || [0, 0]; r[0] += v; if (w) r[1] += v;
        if (!s.p) return;
        var p = ps[lc(s.p)] = ps[lc(s.p)] || { name: s.p, t: s.t, gp: 0, w: 0, pts: 0, roles: {} };
        p.gp += v; if (w) { p.w += v; p.pts += gpts(g); } var q = p.roles[s.r] = p.roles[s.r] || [0, 0]; q[0] += v; if (w) q[1] += v;
      });
    });
    Object.keys(ps).forEach(function (k) { var q = PL[ps[k].name], b = q && q.byT && q.byT[t.id]; if (b && typeof b.score === 'number') ps[k].pts = b.score; });
    return { teams: teams, players: Object.keys(ps).map(function (k) { return ps[k]; }), modes: modes, meth: meth, lib: lib };
  }
  function order(t) { return t.teams.map(function (_, i) { return i; }).sort(function (a, b) { return (t.teams[a].place || 99) - (t.teams[b].place || 99) || (t.teams[b].pts || 0) - (t.teams[a].pts || 0); }); }
  function info(t) {
    var b = [];
    if (t.dates) b.push('Played ' + esc(t.dates)); if (t.org) b.push('organised by ' + esc(t.org));
    if (t.mvp) b.push('MVP <b>' + plList(t.mvp) + '</b>'); if (t.darkHorse) b.push('Dark Horse <b>' + plList(t.darkHorse) + '</b>');
    return b.length ? '<p class="sub">' + b.join(' · ') + '</p>' : '';
  }
  function champ(t) { var w = t.teams.map(function (x, i) { return i; }).filter(function (i) { return isWin(t, i); }); return w.length ? w.map(function (i) { return sw(tcol(t, i)) + ' ' + esc(t.teams[i].name); }).join(' and ') + (w.length > 1 ? ' <span class="sub">(shared)</span>' : '') : '<span class="sub">in progress</span>'; }
  function tgo(id, v, lab) { return K.tgo(id, v, lab); }
  function gameCount(t) { var s = {}; t.games.forEach(function (g) { s[baseG(g.g)] = 1; }); return Object.keys(s).length; }

  /* ---- one tournament, laid out like the Avalon tabs (and the live Avalon #14 page): team colours, captains, draft picks, dark horse ---- */
  var PLC = null;
  function hex(c) { return /^#[0-9A-Fa-f]{6}$/.test(c || '') ? c : '#888888'; }
  function isLight(c) { c = hex(c); var r = parseInt(c.substr(1, 2), 16), g = parseInt(c.substr(3, 2), 16), b = parseInt(c.substr(5, 2), 16); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.82; }
  function tedge(c) { return isLight(c) ? 'color-mix(in srgb, ' + c + ' 60%, #6B7480)' : c; }
  function chipS(t, i) { var c = tcol(t, i); return '<span class="chip2" style="background:' + c + (isLight(c) ? ';box-shadow:0 0 0 1px var(--line)' : '') + '"></span>'; }
  function trS(t, i, cls) { return i >= 0 && t.teams[i] ? ' class="tmrow' + (cls ? ' ' + cls : '') + '" style="--tc:' + tedge(tcol(t, i)) + '"' : (cls ? ' class="' + cls + '"' : ''); }
  function tnm(t, i) { return t.teams[i] ? chipS(t, i) + esc(t.teams[i].name) : ''; }
  function tshort(t, i) { return t.teams[i] ? chipS(t, i) + esc(t.teams[i].name.replace(/^\S+\s+(?=\S)/, '')) : ''; }
  var sRO = 'alpha', sPS = 'team', sPT = -1, sPQ = '', sPR = false, sGT = -1, sGP = '', sGS = 'all';
  try { if (localStorage.getItem('avalon-ro') === 'draft') sRO = 'draft'; } catch (e) {}
  function cntS(n, w) {
    if (!n) return '<span class="sub2">–</span>';
    var r = w / n, d = r - 0.5, a = Math.round(Math.min(1, Math.abs(d) * 2) * 42 + 4);
    return '<span class="hm" style="background:color-mix(in srgb, ' + (d >= 0 ? '#2FA866' : '#E0484E') + ' ' + a + '%, transparent)">' + Math.round(100 * r) + '%</span> <span class="sub2">(' + num(w) + ' of ' + n + ')</span>';
  }
  function dedS(v) { return v ? '<span class="ded">' + num(v) + '</span>' : '<span class="sub2">0</span>'; }
  /* every player of one tournament: the team they played most for, captain, draft pick and round, rank on the score order, dark horse */
  function smeta(t) {
    if (t._m) return t._m;
    var C = tcalc(t), by = {}, role = {}, pick = {}, rnd = {}, col2 = {}, cnt = {};
    t.games.forEach(function (g) { g.slots.forEach(function (s) { if (!s.p) return; var c = cnt[lc(s.p)] = cnt[lc(s.p)] || {}; c[s.t] = (c[s.t] || 0) + 1; }); });
    t.teams.forEach(function (tm) { Object.keys(tm.caps || {}).forEach(function (r) { role[lc(r)] = tm.caps[r]; }); });
    (t.draft || []).forEach(function (d) { var k = lc(d[1]); if (d[0] === 0) { if (!role[k]) role[k] = 'C'; } else if (!(k in pick)) { pick[k] = d[0]; rnd[k] = d[3]; } });
    var P = C.players.map(function (q) {
      var k = lc(q.name), c = cnt[k] || {}, ti = q.t, bt = 0; Object.keys(c).forEach(function (i) { if (c[i] > bt) { bt = c[i]; ti = +i; } });
      var o = { name: q.name, k: k, ti: ti, gp: q.gp, w: q.w, wr: q.gp ? q.w / q.gp : 0, score: q.pts || 0, roles: q.roles, role: role[k] || '' };
      o.pick = o.role === 'C' ? undefined : pick[k]; o.rnd = rnd[k];
      by[k] = o; col2[lc(uni(q.name))] = col2[k] = tedge(tcol(t, ti));
      return o;
    });
    /* roster names with no games still get their team colour */
    t.teams.forEach(function (tm, i) { (tm.roster || []).forEach(function (r) { if (!col2[lc(r)]) col2[lc(r)] = tedge(tcol(t, i)); }); });
    var prev = null, rk = 0;
    P.slice().sort(function (a, b) { return (b.score - a.score) || (b.wr - a.wr) || (b.gp - a.gp) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()); }).forEach(function (p, i) {
      if (!(prev && prev.score === p.score && prev.gp === p.gp)) rk = i + 1; else { prev.tied = 1; p.tied = 1; }
      p.rank = rk; prev = p;
    });
    P.forEach(function (p) { p.dh = p.pick === undefined ? null : p.pick - p.rank; });
    t._m = { P: P, by: by, col: col2, hasDraft: Object.keys(pick).length > 0 };
    return t._m;
  }
  /* each game row on its own (a split game's parts each count as a game), bonus games left out */
  function srows(t) {
    if (t._r) return t._r;
    var st = t.teams.map(function () { return { gp: 0, L: 0, LW: 0, F: 0, FW: 0, H: 0, HW: 0 }; }), modes = {}, n = 0, libW = 0, morder = [];
    t.games.forEach(function (g) {
      if (!counted(g)) return;
      var lw = g.win === 'L', y = modes[g.mode]; if (!y) { y = modes[g.mode] = { n: 0, lib: 0, pts: g.pts, tm: t.teams.map(function () { return { n: 0, w: 0 }; }) }; morder.push(g.mode); }
      n++; if (lw) libW++; y.n++; if (lw) y.lib++;
      g.slots.forEach(function (s) { var x = st[s.t]; if (!x) return; var w = won(s, g); x.gp++; x[s.r]++; if (w) x[s.r + 'W']++; y.tm[s.t].n++; if (w) y.tm[s.t].w++; });
    });
    t._r = { st: st, modes: modes, morder: morder, n: n, libW: libW }; return t._r;
  }
  function nameS(p) { return plF(p.name) + (p.role ? ' <span class="sub2">(' + esc(p.role) + ')</span>' : ''); }
  function rosterS(M, i) {
    var L = M.P.filter(function (p) { return p.ti === i; }), rv = function (p) { return p.role === 'C' ? 0 : p.role === 'VC' ? 1 : 2; };
    return L.sort(function (a, b) {
      if (sRO === 'draft') return (rv(a) === 0 ? -1 : 0) - (rv(b) === 0 ? -1 : 0) || ((a.pick === undefined ? 1e9 : a.pick) - (b.pick === undefined ? 1e9 : b.pick)) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      return rv(a) - rv(b) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
  }
  function roSegS(id, label, M) {
    if (!M.hasDraft) return '';
    return '<div class="filters"><span class="cmp-l" id="' + id + '-l">' + (label || 'Order players') + '</span><div class="seg" role="group" aria-labelledby="' + id + '-l" id="' + id + '"><button type="button" data-v="alpha" aria-pressed="' + (sRO === 'alpha') + '">Alphabetical</button><button type="button" data-v="draft" aria-pressed="' + (sRO === 'draft') + '">Draft order</button></div></div>';
  }
  function roBindS(id) { var e = document.getElementById(id); if (e) e.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { sRO = b.getAttribute('data-v'); try { localStorage.setItem('avalon-ro', sRO); } catch (x) {} K.show(); }); }); }
  function salpha(a, b) { return a.name.toLowerCase().localeCompare(b.name.toLowerCase()); }
  var SSORTS = {
    team: ['Team', null],
    score: ['Score', function (a, b) { return (b.score - a.score) || (b.wr - a.wr) || (b.gp - a.gp) || salpha(a, b); }],
    wr: ['Win rate', function (a, b) { return (b.wr - a.wr) || (b.gp - a.gp) || (b.score - a.score) || salpha(a, b); }],
    w: ['Wins', function (a, b) { return (b.w - a.w) || (b.wr - a.wr) || (b.score - a.score) || salpha(a, b); }],
    gp: ['Games', function (a, b) { return (b.gp - a.gp) || (b.score - a.score) || (b.wr - a.wr) || salpha(a, b); }],
    pick: ['Draft pick', function (a, b) { return ((a.pick === undefined ? 1e9 : a.pick) - (b.pick === undefined ? 1e9 : b.pick)) || salpha(a, b); }],
    dh: ['Dark horse', function (a, b) { return ((b.dh === null ? -1e9 : b.dh) - (a.dh === null ? -1e9 : a.dh)) || salpha(a, b); }],
    player: ['Name', salpha]
  };
  function dhCell(d) { return d === null ? '-' : '<span class="' + (d > 0 ? 'dhu' : d < 0 ? 'dhd' : 'sub2') + '">' + (d > 0 ? '+' : '') + d + '</span>'; }
  function gEl(id) { return document.getElementById(id); }

  function tourn(id, view) {
    var t = T[id], body = K.body, n = t.teams.length, C, M = smeta(t), R = srows(t);
    PLC = M.col;
    if (view === 'standings') {
      var w0 = order(t)[0], h = '<div class="cards3">' +
        '<div class="stat"><div class="k">Games played</div><div class="v">' + R.n + '</div><div class="sub2">counting each part of a split game' + (t.games.some(function (g) { return !counted(g); }) ? ', bonus games left out' : '') + '</div></div>' +
        '<div class="stat"><div class="k">Fascists won</div><div class="v spy-c">' + (R.n ? pc((R.n - R.libW) / R.n) : '–') + '</div><div class="sub2">' + (R.n - R.libW) + ' of ' + R.n + ' games</div></div>' +
        '<div class="stat"><div class="k">' + (t.complete === false ? 'Leader' : 'Champion') + '</div><div class="v" style="font-size:22px">' + champ(t).replace(/<span class="sw"[^>]*><\/span>/g, '') + '</div><div class="sub2">' + num(t.teams[w0].pts) + ' points</div></div></div>';
      h += '<section class="panel"><h2>Standings</h2>' + info(t) + '<p class="sub">Points, wins and team deductions from the tournament\'s sheet; points already include deductions. Ties on points are broken by wins (a split game\'s parts count as a fraction of a win). Each game has one player from every team: four Liberals, two Fascists and Hitler.</p><div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Team</th><th class="r">Points</th><th class="r">Wins</th><th class="r">As Liberal</th><th class="r">As Fascist</th><th class="r">As Hitler</th><th class="r">Team deductions</th></tr></thead><tbody>';
      order(t).forEach(function (i, r) {
        var x = t.teams[i], s = R.st[i];
        h += '<tr' + trS(t, i) + '><td class="sub2">' + (x.place || r + 1) + '</td><td class="tname">' + tnm(t, i) + '</td><td class="r"><b>' + num(x.pts) + '</b></td><td class="r">' + num(x.wins) + '</td><td class="r">' + s.LW + ' of ' + s.L + ' won</td><td class="r">' + s.FW + ' of ' + s.F + ' won</td><td class="r">' + s.HW + ' of ' + s.H + ' won</td><td class="r">' + dedS(x.ded) + '</td></tr>';
      });
      h += '</tbody></table></div></section>';
      var depth = 0, ros = t.teams.map(function (_, i) { var L = rosterS(M, i); depth = Math.max(depth, L.length); return L; });
      h += '<section class="panel"><h2>Rosters</h2><p class="sub">Every player on each team with games played, under their current names (a player who changed team is listed with the team they played most for). Alphabetical is captain' + (t.teams.some(function (x) { return Object.keys(x.caps || {}).some(function (k) { return x.caps[k] === 'VC'; }); }) ? ', vice-captain' : '') + ', then the rest A to Z.</p>' + roSegS('s-ro', '', M) + '<div class="scroll"><table class="dt roster"><thead><tr>';
      t.teams.forEach(function (_, i) { h += '<th colspan="2">' + tnm(t, i) + '</th>'; });
      h += '</tr></thead><tbody>';
      for (var ri = 0; ri < depth; ri++) h += '<tr>' + ros.map(function (L) { var p = L[ri]; return p ? '<td>' + nameS(p) + '</td><td class="r gp">' + num(p.gp) + '</td>' : '<td></td><td></td>'; }).join('') + '</tr>';
      h += '</tbody></table></div></section>';
      body.innerHTML = h; roBindS('s-ro');
    } else if (view === 'odds') {
      var h5 = '<section class="panel"><h2>Finishing odds</h2><p class="sub">' + (t.hist ? 'Each team\'s chance of winning the tournament, from the odds model rebuilt after every game: each game three teams are drawn at random for the Fascist side (two Fascists and Hitler), which wins ' + pc(D.pF) + ' of games (the rate across every Secret Hitler tournament), and every winning team scores the game\'s points (a split game by how many parts it won). Lowest and highest are before the last game was played. Each team\'s points after a game come from its team tab, deductions included.' : 'This tournament\'s sheet has no points for each game, so there are no win chances.') + '</p><div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Team</th><th class="r">Points</th><th class="r">Lowest win chance</th><th class="r">Highest win chance</th></tr></thead><tbody>' +
        order(t).map(function (i, r) { var x = t.teams[i], lo = 1, hi = 0; if (t.hist) t.hist.slice(0, -1).forEach(function (q) { lo = Math.min(lo, q[1][i]); hi = Math.max(hi, q[1][i]); }); return '<tr' + trS(t, i) + '><td class="sub2">' + (x.place || r + 1) + '</td><td class="tname">' + tnm(t, i) + '</td><td class="r"><b>' + num(x.pts) + '</b></td><td class="r">' + (t.hist ? pc(lo) : '') + '</td><td class="r">' + (t.hist ? pc(hi) : '') + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
      var hist = t.hist && t.hist.length > 1 ? t.hist : null, mode = K.mode(), pts = null;
      if (!hist) {
        /* no odds history: each team's points after every game, from the game rows (before any deductions) */
        var by = [], idx = {}, run = t.teams.map(function () { return 0; });
        t.games.forEach(function (g) { var k = baseG(g.g); if (idx[k] === undefined) { idx[k] = by.length; by.push([]); } by[idx[k]].push(g); });
        if (t.games.length && t.games.every(function (g) { return g.pts || !counted(g); })) pts = [{ g: 0, v: run.slice() }].concat(by.map(function (gs, j) { gs.forEach(function (g) { g.slots.forEach(function (s) { if (counted(g) && won(s, g) && run[s.t] !== undefined) run[s.t] += gpts(g); }); }); return { g: baseG(gs[0].g), v: run.slice() }; }));
      }
      if (hist) h5 += '<section class="panel"><h2>Odds by game</h2><div class="seg2" role="group" aria-label="Show"><button type="button" data-m="p1" aria-pressed="' + (mode === 'p1') + '">Win</button><button type="button" data-m="p3" aria-pressed="' + (mode === 'p3') + '">Top 3</button><button type="button" data-m="pts" aria-pressed="' + (mode === 'pts') + '">Points</button></div>';
      else if (pts) h5 += '<section class="panel"><h2>Points by game</h2>';
      if (hist || pts) h5 += '<div class="fig"><div class="tip" hidden></div><svg role="img" aria-label="Each team\'s ' + (hist ? 'odds' : 'points') + ' after every game"></svg></div><ul class="lg"></ul><p class="sub">' + (hist ? '' : 'Points from the game rows, before deductions. ') + 'Hover or tap the chart for each team\'s value; click a team to hide or show it.</p></section>';
      body.innerHTML = h5;
      if (hist) {
        body.querySelectorAll('.seg2 button[data-m]').forEach(function (b) { b.addEventListener('click', function () { K.mode(b.getAttribute('data-m')); K.show(); }); });
        if (['p1', 'p3', 'pts'].indexOf(mode) < 0) mode = 'p1';
        var mx = 1; if (mode === 'pts') hist.forEach(function (x) { x[3].forEach(function (v) { mx = Math.max(mx, v); }); });
        K.chart(body.querySelector('.fig'), t.teams.map(function (x, i) { return { name: x.name, c: tcol(t, i), w: isWin(t, i) ? 3.5 : 2, v: hist.map(function (s) { return mode === 'p1' ? s[1][i] : mode === 'p3' ? s[2][i] : Math.max(0, s[3][i]) / mx; }) }; }),
          hist.map(function (s) { return s[0]; }), 'After game', { legend: body.querySelector('.lg'), hidden: K.hide(), tipHead: function (i) { return i ? 'After game ' + hist[i][0] : 'Before game 1'; },
            fmt: mode === 'pts' ? function (v) { return num(v * mx) + ' pts'; } : pc, yl: mode === 'pts' ? function (v) { return num(v * mx); } : null });
      } else if (pts) {
        var m2 = 1; pts.forEach(function (x) { x.v.forEach(function (v) { m2 = Math.max(m2, v); }); });
        K.chart(body.querySelector('.fig'), t.teams.map(function (x, i) { return { name: x.name, c: tcol(t, i), w: isWin(t, i) ? 3.5 : 2, v: pts.map(function (s) { return s.v[i] / m2; }) }; }),
          pts.map(function (s) { return s.g; }), 'After game', { legend: body.querySelector('.lg'), hidden: K.hide(), tipHead: function (i) { return i ? 'After game ' + pts[i].g : 'Before game 1'; },
            fmt: function (v) { return num(v * m2) + ' pts'; }, yl: function (v) { return num(v * m2); } });
      }
    } else if (view === 'games') {
      var pq = lc(sGP), plist = M.P.map(function (p) { return p.name; }).sort(function (a, b) { return lc(a).localeCompare(lc(b)); });
      var h2 = '<section class="panel"><h2>Results</h2><p class="sub">Every game with each team\'s player, role and the points a win scored. Highlighted cells won. Split games show each part, worth its fraction of a game.</p><div class="filters">' +
        '<label class="sr" for="sg-team">Team</label><select class="in" id="sg-team"><option value="-1">All teams</option>' + t.teams.map(function (x, i) { return '<option value="' + i + '"' + (sGT === i ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' +
        '<label class="sr" for="sg-player">Player</label><select class="in" id="sg-player"><option value="">All players</option>' + plist.map(function (p) { return '<option' + (lc(p) === pq ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
        '<label class="sr" for="sg-show">Which games</label><select class="in" id="sg-show">' + [['all', 'All games'], ['L', 'Liberals won'], ['F', 'Fascists won']].map(function (o) { return '<option value="' + o[0] + '"' + (sGS === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
        '<div class="scroll"><table class="dt gtab"><thead><tr><th class="c0">Game</th><th>Result</th>';
      t.teams.forEach(function (x, i) { if (sGT < 0 || sGT === i) h2 += '<th class="slot">' + tnm(t, i) + '</th>'; });
      h2 += '</tr></thead><tbody>';
      var shown = 0;
      t.games.forEach(function (g) {
        if (sGS !== 'all' && g.win !== sGS) return;
        if (pq && !g.slots.some(function (s) { return lc(s.p) === pq && (sGT < 0 || sGT === s.t); })) return;
        shown++;
        var cells = t.teams.map(function () { return '<td class="slot"></td>'; });
        g.slots.forEach(function (s) {
          var w = won(s, g), sd = s.r === 'L' ? 'res' : 'spy';
          cells[s.t] = '<td class="slot ' + sd + (w ? ' won' : '') + (pq && lc(s.p) === pq ? ' me' : '') + '"><b>' + pl(s.p) + '</b><span>' + esc(ROLE[s.r] || s.r) + ' · ' + num(w && counted(g) ? gpts(g) : 0) + ' pts</span>' + (s.coach ? '<span><br>coached by ' + String(s.coach).split(/\s*[\/&]\s*/).map(function (c) { return pl(c); }).join(' / ') + '</span>' : '') + '</td>';
        });
        h2 += '<tr><td class="c0"><div class="gl1">' + esc(g.g) + ' · ' + esc(modeName(g.mode)) + '</div><div class="sub2">' + (val(g) < 1 ? 'part worth ' + num(val(g)) + ' of a game' : '') + (g.bonus ? 'bonus, not counted' : '') + '</div></td><td><span class="badge ' + (g.win === 'L' ? 'res' : 'spy') + '">' + (g.win === 'L' ? 'Liberals' : 'Fascists') + ' won</span>' + (g.method ? '<div class="sub2">' + esc(g.method) + '</div>' : '') + '</td>' +
          cells.filter(function (_, i) { return sGT < 0 || sGT === i; }).join('') + '</tr>';
      });
      body.innerHTML = h2 + '</tbody></table></div>' + (shown ? '' : '<p class="empty">No games match.</p>') + '</section>';
      gEl('sg-team').addEventListener('change', function (e) { sGT = +e.target.value; K.show(); });
      gEl('sg-player').addEventListener('change', function (e) { sGP = e.target.value; K.show(); });
      gEl('sg-show').addEventListener('change', function (e) { sGS = e.target.value; K.show(); });
    } else if (view === 'tstats') {
      var st = R.st, head = function (lab) { return '<div class="scroll"><table class="dt roles"><thead><tr><th>' + lab + '</th>' + t.teams.map(function (_, i) { return '<th class="r">' + tshort(t, i) + '</th>'; }).join('') + '</tr></thead><tbody>'; };
      var h3 = '<section class="panel"><h2>Team win rate by role</h2><p class="sub">Games each team played in each role, with its win rate in brackets. Each part of a split game counts as its own game.</p>' + head('Role') +
        '<tr class="sec res"><th scope="row">Liberal</th>' + st.map(function (x) { return '<td class="r"><b>' + cntS(x.L, x.LW) + '</b></td>'; }).join('') + '</tr>' +
        '<tr class="sec spy"><th scope="row">All Fascist side</th>' + st.map(function (x) { return '<td class="r"><b>' + cntS(x.F + x.H, x.FW + x.HW) + '</b></td>'; }).join('') + '</tr>' +
        '<tr class="spy"><th scope="row" class="rl">Fascist</th>' + st.map(function (x) { return '<td class="r">' + cntS(x.F, x.FW) + '</td>'; }).join('') + '</tr>' +
        '<tr class="spy"><th scope="row" class="rl">Hitler</th>' + st.map(function (x) { return '<td class="r">' + cntS(x.H, x.HW) + '</td>'; }).join('') + '</tr></tbody></table></div></section>';
      var ms = R.morder.slice().sort(function (a, b) { return R.modes[b].n - R.modes[a].n; });
      h3 += '<section class="panel"><h2>Team win rate by game mode</h2><p class="sub">Games each team played of each mode, with its win rate in brackets. Each part of a split game counts as its own game.</p>' + head('Game mode');
      ms.forEach(function (k) { h3 += '<tr><th scope="row">' + esc(modeName(k)) + '</th>' + R.modes[k].tm.map(function (y) { return '<td class="r">' + cntS(y.n, y.w) + '</td>'; }).join('') + '</tr>'; });
      h3 += '</tbody></table></div></section>';
      C = tcalc(t);
      h3 += '<section class="panel"><h2>Win rate by game mode</h2><p class="sub">Which side won each mode of game. Each part of a split game counts as its own game. Points are what a win scored on this tournament\'s sheet.</p><div class="scroll"><table class="dt gtypes"><thead><tr><th>Game mode</th><th class="r">Points</th><th class="r">Played</th><th class="r">Liberals won</th><th class="r">Fascists won</th></tr></thead><tbody>';
      ms.forEach(function (k) { var x = R.modes[k]; h3 += '<tr><th scope="row">' + esc(modeName(k)) + '</th><td class="r">' + (x.pts ? num(x.pts) : '') + '</td><td class="r">' + x.n + '</td><td class="r">' + cntS(x.n, x.lib) + '</td><td class="r">' + cntS(x.n, x.n - x.lib) + '</td></tr>'; });
      h3 += '<tr class="tot"><th scope="row">All games</th><td></td><td class="r"><b>' + R.n + '</b></td><td class="r"><b>' + cntS(R.n, R.libW) + '</b></td><td class="r"><b>' + cntS(R.n, R.n - R.libW) + '</b></td></tr></tbody></table></div>' +
        (Object.keys(C.meth).length ? '<h3>How games were won</h3><p>' + Object.keys(C.meth).sort(function (a, b) { return C.meth[b] - C.meth[a]; }).map(function (k) { return esc(k) + ' ' + num(C.meth[k]); }).join(' · ') + '</p>' : '') + '</section>';
      body.innerHTML = h3;
    } else if (view === 'players') {
      if (!M.hasDraft && (sPS === 'pick' || sPS === 'dh')) sPS = 'team';
      var list = M.P.filter(function (p) { return (sPT < 0 || p.ti === sPT) && (!sPQ || lc(p.name).indexOf(sPQ) >= 0); });
      if (sPS === 'team') { var pos = {}; t.teams.forEach(function (_, i) { rosterS(M, i).forEach(function (p, k) { pos[p.k] = k; }); }); list.sort(function (a, b) { return (a.ti - b.ti) || (pos[a.k] - pos[b.k]); }); }
      else list.sort(SSORTS[sPS][1]);
      var sk = Object.keys(SSORTS).filter(function (k) { return M.hasDraft || (k !== 'pick' && k !== 'dh'); });
      var h4 = '<section class="panel">' + K.hgo('Players', K.vgo('aplayers', 'All-time players')) + '<p class="sub">Personal scores are the sheet\'s; games and wins are from the game rows (a split game\'s parts count as fractions). Players on the same score and the same games are tied and share a rank, shown with =; otherwise the order is a better win rate, then more games.' + (M.hasDraft ? ' Draft pick is the overall pick from the team tabs' + (t.n >= 14 ? '' : ' (assuming a snake draft in the sheet\'s team order)') + '; dark horse is draft pick minus rank on the score order, so a late pick ranked high scores well. Captains weren\'t picked, so they show -, as do players added after the draft.' : ' This tournament\'s sheet has no draft, so there are no draft picks or dark horse numbers.') + '</p>' +
        '<div class="filters"><label class="sr" for="sp-q">Find a player</label><input class="in" id="sp-q" type="search" placeholder="Find a player" value="' + esc(sPQ) + '">' +
        '<label class="sr" for="sp-team">Team</label><select class="in" id="sp-team"><option value="-1">All teams</option>' + t.teams.map(function (x, i) { return '<option value="' + i + '"' + (sPT === i ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' +
        '<span class="cmp-l" id="sp-sort-l">Sort by</span><div class="seg" role="group" aria-labelledby="sp-sort-l" id="sp-sort">' + sk.map(function (k) { return '<button type="button" data-k="' + k + '" aria-pressed="' + (sPS === k) + '">' + SSORTS[k][0] + '</button>'; }).join('') + '</div>' +
        '<span class="cmp-l" id="sp-rl-l">Roles</span><div class="seg" role="group" aria-labelledby="sp-rl-l" id="sp-rl"><button type="button" data-r="0" aria-pressed="' + !sPR + '">Hide</button><button type="button" data-r="1" aria-pressed="' + sPR + '">Show</button></div></div>' +
        (sPS === 'team' ? roSegS('sp-ro', 'Order players within team', M) : '') +
        '<div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Player</th><th>Team</th><th class="r">Games</th><th class="r">Wins</th><th class="r">Win rate</th><th class="r">Score</th>' + (sPS === 'dh' ? '<th class="r">Rank</th>' : '') + (M.hasDraft ? '<th class="r">Draft pick</th><th class="r">Dark horse</th>' : '') +
        (sPR ? '<th class="r">Liberal</th><th class="r">Fascist</th><th class="r">Hitler</th>' : '') + '</tr></thead><tbody>';
      list.forEach(function (p, k) {
        h4 += '<tr' + trS(t, p.ti) + '><td class="sub2">' + (sPS === 'score' ? (p.tied ? '=' : '') + p.rank : k + 1) + '</td><td><b>' + nameS(p) + '</b></td><td class="tname">' + tnm(t, p.ti) + '</td><td class="r">' + num(p.gp) + '</td><td class="r">' + num(p.w) + '</td><td class="r">' + (p.gp ? pc(p.wr) : '–') + '</td><td class="r"><b>' + num(p.score) + '</b></td>' +
          (sPS === 'dh' ? '<td class="r">' + (p.tied ? '=' : '') + p.rank + '</td>' : '') + (M.hasDraft ? '<td class="r">' + (p.pick === undefined ? '-' : p.pick) + '</td><td class="r">' + dhCell(p.dh) + '</td>' : '') +
          (sPR ? '<td class="r">' + wl(p.roles.L) + '</td><td class="r">' + wl(p.roles.F) + '</td><td class="r">' + wl(p.roles.H) + '</td>' : '') + '</tr>';
      });
      body.innerHTML = h4 + '</tbody></table></div>' + (list.length ? '' : '<p class="empty">No players match.</p>') + '</section>';
      gEl('sp-q').addEventListener('input', function (e) { sPQ = lc(e.target.value.trim()); K.show(); var nq = gEl('sp-q'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); });
      gEl('sp-team').addEventListener('change', function (e) { sPT = +e.target.value; K.show(); });
      document.querySelectorAll('#sp-sort button').forEach(function (b) { b.addEventListener('click', function () { sPS = b.getAttribute('data-k'); K.show(); }); });
      document.querySelectorAll('#sp-rl button').forEach(function (b) { b.addEventListener('click', function () { sPR = b.getAttribute('data-r') === '1'; K.show(); }); });
      roBindS('sp-ro');
    } else if (view === 'fantasy') {
      var F = t.fantasy, md = { 1: '🥇', 2: '🥈', 3: '🥉' };
      body.innerHTML = '<section class="panel">' + K.hgo('Fantasy league', K.vgo('afantasy', 'All-time fantasy')) + '<p class="sub">Each drafter\'s team, games played (G), points and points per game, from the tournament sheet\'s Fantasy League tab' + (F.opt ? '; Optimal Fantasy is the best possible fantasy team' : '') + '. Only the totals were kept from this sheet, so each drafter\'s picks are not shown.</p><div class="scroll"><table class="dt fzt2"><thead><tr><th>Rank</th><th>Team</th><th class="r">G</th><th class="r">Pts</th><th class="r">PPG</th>' + (F.opt ? '<th class="r">% of best possible</th>' : '') + '</tr></thead><tbody>' +
        (F.opt ? '<tr class="pin pinlast"><td>-</td><td><b>Optimal Fantasy</b></td><td></td><td class="r"><b>' + num(F.opt) + '</b></td><td></td><td class="r">100%</td></tr>' : '') +
        F.rows.map(function (f) { return '<tr><td>' + (md[f[0]] || esc(f[0])) + '</td><td><b>' + esc(f[2]) + '</b>' + (f[1] ? '<div class="sub2">' + (pOf(f[1]) ? pl(pOf(f[1]).name) : esc(f[1])) + '</div>' : '') + '</td><td class="r">' + num(f[3]) + '</td><td class="r"><b>' + num(f[5]) + '</b></td><td class="r">' + (f[3] ? (f[5] / f[3]).toFixed(2) : '') + '</td>' + (F.opt ? '<td class="r">' + pc(f[5] / F.opt) + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div></section>';
    } else if (view === 'draft') {
      var dl = t.draft, rows = {}, mxp = 0, mxr = 0, gone = [];
      dl.forEach(function (d) { (rows[d[3]] = rows[d[3]] || {})[d[2]] = ((rows[d[3]] || {})[d[2]] || []).concat([d]); mxp = Math.max(mxp, d[0]); mxr = Math.max(mxr, d[3]); });
      var cell = function (L) {
        if (!L) return '<td></td>';
        return '<td' + (L.some(function (d) { var p = M.by[lc(d[1])]; return p && (p.role === 'C' || p.role === 'VC'); }) ? ' class="b"' : '') + '>' + L.map(function (d) {
          var p = M.by[lc(d[1])];
          return '<span class="pn">' + (pOf(d[1]) ? pl(pOf(d[1]).name) : esc(d[1])) + '</span><div class="sub2">' + (d[0] ? '#' + d[0] + ' · ' : '') + (p ? num(p.gp) + (p.gp === 1 ? ' game · ' : ' games · ') + num(p.score) + ' pts' : pOf(d[1]) ? 'no games in this tournament' : 'name not matched to a player') + (p && p.ti !== d[2] ? '<br>played for ' + tshort(t, p.ti) : '') + '</div>';
        }).join('') + '</td>';
      };
      var h6 = '<section class="panel">' + K.hgo('Draft', K.vgo('adraft', 'All-time draft')) + '<p class="sub">Each team\'s picks by round, from the team tabs, with each pick\'s overall pick number, games and personal points. ' + (t.n >= 14 ? 'Pick numbers are from the team tabs.' : 'The pick number assumes a snake draft in the sheet\'s team order (the first team picks first in round 1, last in round 2, and so on).') + ' Captains were not drafted.</p><div class="scroll"><table class="dt draft"><thead><tr><th>Round</th>' + t.teams.map(function (_, i) { return '<th>' + tnm(t, i) + '</th>'; }).join('') + '</tr></thead><tbody>';
      for (var r = 0; r <= mxr; r++) if (rows[r]) h6 += '<tr><th scope="row">' + (r === 0 ? 'Captain' : r) + '</th>' + t.teams.map(function (_, i) { return cell(rows[r][i]); }).join('') + '</tr>';
      h6 += '</tbody></table></div>';
      var drafted = {}; dl.forEach(function (d) { drafted[lc(d[1])] = 1; });
      var later = M.P.filter(function (p) { return !drafted[p.k]; });
      if (later.length) h6 += '<h3>Not in the draft</h3><ul class="plain"><li>Played without a pick (added later or a sub): ' + later.map(function (p) { return chipS(t, p.ti) + pl(p.name); }).join(', ') + '</li></ul>';
      h6 += '</section><section class="panel"><h2>Pick order</h2><p class="sub">Every pick in order: games played, win rate, personal score, dark horse (pick minus rank on the score order) and how early the pick was (100% is first).</p><div class="scroll"><table class="dt"><thead><tr><th class="r">Pick</th><th class="r">Round</th><th>Player</th><th>Team</th><th class="r">Games</th><th class="r">Win rate</th><th class="r">Score</th><th class="r">Dark horse</th><th class="r">Pick percentile</th></tr></thead><tbody>' +
        dl.map(function (d) { var q = M.by[lc(d[1])]; return '<tr' + trS(t, d[2]) + '><td class="r sub2">' + (d[0] || 'C') + '</td><td class="r">' + (d[3] || '') + '</td><td>' + (pOf(d[1]) ? plF(pOf(d[1]).name) : esc(d[1]) + ' <span class="sub">(name not matched to a player)</span>') + '</td><td class="tname">' + tnm(t, d[2]) + '</td><td class="r">' + (q ? num(q.gp) : '') + '</td><td class="r">' + (q && q.gp ? pc(q.w / q.gp) : '') + '</td><td class="r">' + (q ? num(q.score) : '') + '</td><td class="r">' + (q && d[0] ? dhCell(q.dh) : '-') + '</td><td class="r">' + (d[0] ? pc(mxp > 1 ? 1 - (d[0] - 1) / (mxp - 1) : 1) : '') + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
      body.innerHTML = h6;
    } else if (view === 'scoring') {
      var SC = {}, parts = {};
      t.games.forEach(function (g) { if (counted(g)) parts[baseG(g.g)] = (parts[baseG(g.g)] || []).concat([g]); });
      Object.keys(t.gs).forEach(function (b) { var ps = parts[b] || [], m = ps.length, k = (ps[0] ? ps[0].mode : '?') + '|' + m + '|' + t.gs[b].join(','); var x = SC[k] = SC[k] || { mode: ps[0] ? ps[0].mode : '?', m: m, tbl: t.gs[b], n: 0 }; x.n++; });
      body.innerHTML = '<section class="panel"><h2>Scoring</h2><p class="sub">Read from the team tabs: the points a winning team scored, by game mode (the same for Liberal and Fascist wins). A split game of 3 or 4 parts scores by how many parts a team won. Deductions are left out.</p><div class="scroll"><table class="dt"><thead><tr><th>Game mode</th><th class="n">Points for a win</th><th class="n">Games</th></tr></thead><tbody>' +
        Object.keys(SC).sort(function (a, b) { return SC[b].n - SC[a].n; }).map(function (k) { var x = SC[k];
          return '<tr><td>' + esc(modeName(x.mode)) + (x.m > 1 ? ' <span class="sub">(' + x.m + ' parts)</span>' : '') + '</td><td class="n">' + (x.m > 1 ? x.tbl.slice(1).map(function (v, c) { return (c + 1) + ' won: ' + num(v); }).join(', ') : num(x.tbl[0])) + '</td><td class="n">' + x.n + '</td></tr>'; }).join('') +
        '</tbody></table></div><p class="sub"><a href="https://docs.google.com/spreadsheets/d/' + esc(t.sheet) + '/edit">Open the sheet</a></p></section>';

    }
  }

  /* ---- all-time ---- */
  function done() { return IDS.filter(function (id) { return T[id].complete !== false; }); }
  function rng() { var d = done().map(function (id) { return T[id].n; }).sort(function (a, b) { return a - b; }); return d.length ? 'SH #' + d[0] + ' to #' + d[d.length - 1] : 'no finished tournaments'; }
  function hofHtml() {
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: Hall of Fame' : 'Hall of Fame') + '</h2><p class="sub">Champions, MVP and Dark Horse from the Secret Hitler global sheet.</p><div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Dates</th><th>Champion</th><th>MVP</th><th>Dark Horse</th><th>Organised by</th></tr></thead><tbody>' +
      IDS.map(function (id) { var t = T[id]; return '<tr><td>' + tgo(id, 'standings', tlab(id)) + '</td><td class="sub">' + esc(t.dates || '') + '</td><td>' + champ(t) + '</td><td>' + plList(t.mvp) + '</td><td>' + plList(t.darkHorse) + '</td><td>' + esc(t.org || '') + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }
  function libCell(r) { return '<td class="n" style="background:color-mix(in srgb, ' + (r >= 0.5 ? '#2f7fd0' : '#d0452f') + ' ' + Math.round(Math.min(1, Math.abs(r - 0.5) * 2.2) * 70 + 6) + '%, transparent)">' + pc(r) + '</td>'; }
  function tournsHtml() {
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: tournaments' : 'Tournaments') + '</h2><div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Champion</th><th class="n">Teams</th><th class="n">Games</th><th class="n">Liberal win rate</th></tr></thead><tbody>' +
      IDS.map(function (id) { var t = T[id], C = tcalc(t); return '<tr><td>' + tgo(id, 'standings', tlab(id)) + '</td><td>' + champ(t) + '</td><td class="n">' + t.teams.length + '</td><td class="n">' + gameCount(t) + '</td>' + (C.lib[0] ? libCell(C.lib[1] / C.lib[0]) : '<td></td>') + '</tr>'; }).join('') + '</tbody></table></div></section>';
  }
  function teamsHtml() {
    var rows = [];
    IDS.forEach(function (id) { var t = T[id], C = tcalc(t), ng = gameCount(t); t.teams.forEach(function (x, i) { rows.push({ id: id, c: tcol(t, i), x: x, champ: isWin(t, i), wr: C.teams[i].gp ? C.teams[i].w / C.teams[i].gp : 0, gp: C.teams[i].gp, ng: ng }); }); });
    rows.sort(function (a, b) { return b.wr - a.wr; });
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: every team, compared' : 'Every team, compared') + '</h2><p class="sub">Every team of every tournament by game win rate (wins out of games played, a split game\'s parts as fractions), since points per game differ between tournaments.</p><div class="scroll"><table class="dt"><thead><tr><th class="n">#</th><th>Team</th><th class="n">Tournament</th><th class="n">Place</th><th class="n">Points</th><th class="n">Game wins</th><th class="n">Win rate</th></tr></thead><tbody>' +
      rows.map(function (r, k) { return '<tr' + (r.champ ? ' class="champ"' : '') + '><td class="n">' + (k + 1) + '</td><td>' + sw(r.c) + ' ' + esc(r.x.name) + '</td><td class="n">' + tgo(r.id, 'tstats', tlab(r.id)) + '</td><td class="n">' + (r.x.place || '') + '</td><td class="n">' + num(r.x.pts) + '</td><td class="n">' + num(r.x.wins) + '</td><td class="n">' + pc(r.wr) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }
  /* leaderboards: [title, value(p), format, minimum note, filter(p)] */
  function boards() {
    var rr = function (r, min) { return { f: function (p) { var a = p.roles[r]; return a && a[0] >= min; }, v: function (p) { return p.roles[r][1] / p.roles[r][0]; }, fmt: pc, x: function (p) { return num(p.roles[r][0]) + ' games'; }, min: min + '+ games as ' + ROLE[r] }; };
    return [
      { t: 'Most tournaments', v: function (p) { return p.nt; }, fmt: String },
      { t: 'Most titles', f: function (p) { return p.titles.length; }, v: function (p) { return p.titles.length; }, fmt: String, x: function (p) { return p.titles.map(tlab).join(', '); } },
      { t: 'Most games', v: function (p) { return p.gp; }, fmt: num },
      { t: 'Most wins', v: function (p) { return p.w; }, fmt: num },
      { t: 'Most points', v: function (p) { return p.score; }, fmt: num },
      { t: 'Win rate', f: function (p) { return p.gp >= 30; }, v: function (p) { return p.w / p.gp; }, fmt: pc, x: function (p) { return num(p.gp) + ' games'; }, min: '30+ games' },
      Object.assign({ t: 'Liberal win rate' }, rr('L', 15)), Object.assign({ t: 'Fascist win rate' }, rr('F', 8)), Object.assign({ t: 'Hitler win rate' }, rr('H', 4)),
      { t: 'Best average place', f: function (p) { return p.places.length >= 3; }, v: function (p) { return -p.avgPlace; }, fmt: function (v) { return num(-v); }, x: function (p) { return p.places.length + ' tournaments'; }, min: '3+ tournaments' }
    ];
  }
  function board(b, list) {
    var L = list.filter(function (p) { return b.f ? b.f(p) : b.v(p) > 0; }).sort(function (a, c) { return b.v(c) - b.v(a) || c.gp - a.gp; }), top = L.slice(0, 10), rk = [];
    top.forEach(function (p, i) { rk[i] = i && b.v(p) === b.v(top[i - 1]) ? rk[i - 1] : i + 1; });
    return '<div class="lb"><h3>' + esc(b.t) + (b.min ? ' (' + esc(b.min) + ')' : '') + '</h3><table class="dt"><tbody>' + top.map(function (p, i) { return '<tr><td class="n">' + ((i && rk[i] === rk[i - 1]) || (top[i + 1] && rk[i + 1] === rk[i]) ? '=' : '') + rk[i] + '</td><td>' + (p.key ? '<button type="button" class="pl" data-pl="' + esc(p.key) + '">' + esc(p.key) + '</button>' : pl(p.name)) + '</td><td class="n"><b>' + b.fmt(b.v(p)) + '</b></td><td class="n sub">' + (b.x ? b.x(p) : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function leadHtml() {
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: leaderboards' : 'Leaderboards') + '</h2><p class="sub">Secret Hitler tournaments ' + rng() + ', from the game rows (a split game\'s parts count as fractions). Players level on a board share a rank, shown with =.</p><div class="lbs">' + boards().map(function (b) { return board(b, allP()); }).join('') + '</div></section>';
  }
  function playersHtml() {
    var ps = allP().filter(function (p) { return p.gp >= 10; }).sort(function (a, b) { return b.titles.length - a.titles.length || b.gp - a.gp; });
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: players' : 'Players across tournaments') + '</h2><p class="sub">Players with 10 or more games, by titles then games. A title means playing for the winning team.</p><div class="scroll"><table class="dt"><thead><tr><th>Player</th><th class="n">Tournaments</th><th class="n">Titles</th><th class="n">Avg place</th><th class="n">Games</th><th class="n">Win rate</th><th class="n">Liberal</th><th class="n">Fascist</th><th class="n">Hitler</th><th class="n">Points</th></tr></thead><tbody>' +
      ps.map(function (p) { return '<tr><td>' + pl(p.name) + '</td><td class="n">' + p.nt + '</td><td class="n">' + (p.titles.length ? p.titles.length + ' <span class="sub">(' + p.titles.map(tlab).join(', ') + ')</span>' : '') + '</td><td class="n">' + (p.avgPlace ? num(p.avgPlace) : '') + '</td><td class="n">' + num(p.gp) + '</td><td class="n">' + pc(p.w / p.gp) + '</td><td class="n">' + wr(p.roles.L) + '</td><td class="n">' + wr(p.roles.F) + '</td><td class="n">' + wr(p.roles.H) + '</td><td class="n">' + num(p.score) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }
  function overallHtml() {
    var G = [0, 0], R = {}, M = {}, by = [];
    IDS.slice().reverse().forEach(function (id) {
      var C = tcalc(T[id]); G[0] += C.lib[0]; G[1] += C.lib[1]; by.push([id, C.lib]);
      Object.keys(C.meth).forEach(function (k) { M[k] = (M[k] || 0) + C.meth[k]; });
    });
    allP().forEach(function (p) { Object.keys(p.roles).forEach(function (r) { var a = R[r] = R[r] || [0, 0]; a[0] += p.roles[r][0]; a[1] += p.roles[r][1]; }); });
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: across all tournaments' : 'Across all tournaments') + '</h2><div class="scroll"><table class="dt"><tbody>' +
      '<tr><th>Tournaments</th><td class="n">' + IDS.length + '</td></tr><tr><th>Games played (a split game\'s parts as fractions)</th><td class="n">' + num(G[0]) + '</td></tr>' +
      '<tr><th>Liberal win rate</th><td class="n">' + pc(G[0] ? G[1] / G[0] : null) + '</td></tr>' +
      ['L', 'F', 'H'].map(function (r) { return '<tr><th>Win rate as ' + ROLE[r] + ' (player games)</th><td class="n">' + wr(R[r]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      (Object.keys(M).length ? '<h3>How games were won</h3><p>' + Object.keys(M).sort(function (a, b) { return M[b] - M[a]; }).map(function (k) { return esc(k) + ' ' + num(M[k]); }).join(' · ') + '</p>' : '') + '</section>' +
      '<section class="panel"><h2>Liberal win rate by tournament</h2><div class="scroll"><table class="dt"><thead><tr><th>#</th><th class="n">Games</th><th class="n">Liberal wins</th><th class="n">Liberal win rate</th></tr></thead><tbody>' +
      by.map(function (x) { return '<tr><td>' + tgo(x[0], 'tstats', tlab(x[0])) + '</td><td class="n">' + num(x[1][0]) + '</td><td class="n">' + num(x[1][1]) + '</td>' + (x[1][0] ? libCell(x[1][1] / x[1][0]) : '<td></td>') + '</tr>'; }).join('') + '</tbody></table></div></section>';
  }
  function modesHtml() {
    var M = {};
    IDS.forEach(function (id) { var C = tcalc(T[id]); Object.keys(C.modes).forEach(function (k) { var a = M[k] = M[k] || [0, 0, {}]; a[0] += C.modes[k][0]; a[1] += C.modes[k][1]; a[2][id] = 1; }); });
    return '<section class="panel"><h2>Game modes</h2><p class="sub">Liberal win rate in each game mode across ' + rng() + '. Mode codes as written in the global sheet; a split game\'s parts count as fractions.</p><div class="scroll"><table class="dt"><thead><tr><th>Mode</th><th>Code</th><th class="n">Games</th><th class="n">Liberal wins</th><th class="n">Liberal win rate</th><th class="n">Tournaments</th></tr></thead><tbody>' +
      Object.keys(M).sort(function (a, b) { return M[b][0] - M[a][0]; }).map(function (k) { var a = M[k]; return '<tr><td>' + esc(modeName(k)) + '</td><td class="sub">' + esc(k) + '</td><td class="n">' + num(a[0]) + '</td><td class="n">' + num(a[1]) + '</td>' + libCell(a[1] / a[0]) + '<td class="n">' + Object.keys(a[2]).length + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }
  /* games with and against one player: same side = both Liberal, or both on the Fascist side (Fascist or Hitler) */
  function pairs(name) {
    var me = lc(name), mt = {}, op = {};
    IDS.forEach(function (id) { T[id].games.forEach(function (g) {
      if (!counted(g)) return; var s0 = null; g.slots.forEach(function (s) { if (lc(s.p) === me) s0 = s; }); if (!s0) return;
      var v = val(g), w = won(s0, g), side = s0.r === 'L';
      g.slots.forEach(function (s) { if (s === s0 || !s.p) return; var same = (s.r === 'L') === side, m = same ? mt : op, k = lc(s.p); var a = m[k] = m[k] || [s.p, 0, 0]; a[1] += v; if (w) a[2] += v; });
    }); });
    return { mt: Object.keys(mt).map(function (k) { return mt[k]; }), op: Object.keys(op).map(function (k) { return op[k]; }) };
  }
  function mtab(title, rows, lab, all) {
    return '<div><h3>' + title + '</h3><div class="scroll"><table class="dt"><thead><tr><th>Player</th><th class="n">Games</th><th class="n">' + lab + '</th><th class="n">Win rate</th></tr></thead><tbody>' + rows.slice(0, all ? 999 : 15).map(function (r) { return '<tr><td>' + pl(r[0]) + '</td><td class="n">' + num(r[1]) + '</td><td class="n">' + num(r[2]) + '</td><td class="n">' + pc(r[1] ? r[2] / r[1] : null) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  }
  var h2hAll = false, h2hS = null;
  function h2hHtml(name) {
    var names = allP().filter(function (p) { return p.gp >= 5; }).map(function (p) { return p.name; }).sort(function (a, b) { return lc(a) < lc(b) ? -1 : 1; });
    if (!name || names.indexOf(name) < 0) name = names[0];
    h2hS = name; var P = pairs(name), sid = both() ? 'shh2h-s' : 'h2h-s';
    P.mt.sort(function (a, b) { return b[1] - a[1] || b[2] - a[2]; }); P.op.sort(function (a, b) { return b[1] - a[1] || b[2] - a[2]; });
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: head to head' : 'Head to head') + '</h2><p class="sub">For one player: games on the same side as each other player (both Liberal, or both on the Fascist side), and games against them, in ' + rng() + '.</p><div class="tsel"><label for="' + sid + '">Player</label><select id="' + sid + '">' + names.map(function (n) { return '<option' + (n === name ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select> <button type="button" class="lgb" id="sh-h2h-all">' + (h2hAll ? 'Show top 15' : 'Show everyone') + '</button></div><div class="two">' +
      mtab('With (same side)', P.mt, 'Won together', h2hAll) + mtab('Against', P.op, esc(name) + ' won', h2hAll) + '</div></section>';
  }
  function h2hWire(setter) {
    var b = K.body, sel = b.querySelector(both() ? '#shh2h-s' : '#h2h-s');
    if (sel) sel.addEventListener('change', function (e) { setter(e.target.value); K.show(); });
    var a = b.querySelector('#sh-h2h-all'); if (a) a.addEventListener('click', function () { h2hAll = !h2hAll; K.show(); });
  }

  /* ---- profile ---- */
  function box(v, lab, det, tint) { return '<div' + (tint ? ' style="--tint:' + tint + '"' : '') + '><p class="hd"><b>' + v + '</b> ' + lab + '</p>' + (det ? '<p class="dt2">' + det + '</p>' : '') + '</div>'; }
  function shProfileBody(p) {
    var ids = IDS.filter(function (id) { return p.byT[id]; });
    var h = '';
    h += ids.map(function (id) {
      var t = T[id], m = p.byT[id], tm = t.teams[m.team] || {}, pl0 = isWin(t, m.team) ? 1 : tm.place, pcl = pl0 === 1 ? ' g1' : pl0 === 2 ? ' g2' : pl0 === 3 ? ' g3' : '';
      return '<details class="pf"><summary><b class="tid">' + tlab(id) + '</b><span class="tnm">' + (tm.name ? sw(tcol(t, m.team)) + ' ' + esc(tm.name) : '<span class="sub">coach only</span>') + '</span>' +
        '<span class="plc">' + (pl0 ? '<span class="pbad' + pcl + '">' + K.ord(pl0) + '</span><span class="sub">of ' + t.teams.length + '</span>' : '') + '</span>' +
        '<span class="pst"><span>' + num(m.gp) + ' games</span><span>' + pc(m.gp ? m.w / m.gp : null) + ' won</span><span>' + num(m.pts) + ' pts</span></span><span class="pdr"></span><span class="more">games ▾</span></summary>' +
        '<p class="pf-go">' + tgo(id, 'standings', 'Open ' + tlab(id) + ' standings →') + tgo(id, 'games', 'Results') + tgo(id, 'players', 'Player statistics') + '</p>' +
        '<div class="scroll"><table class="dt pf-m"><thead><tr><th>Game</th><th>Mode</th><th>Role</th><th>Result</th><th class="n">Pts</th><th>With</th><th>Against</th></tr></thead><tbody>' +
        m.games.map(function (x) {
          var g = x.g, s = x.s, w = won(s, g), side = s.r === 'L';
          var wi = g.slots.filter(function (q) { return q !== s && q.p && (q.r === 'L') === side; }), ag = g.slots.filter(function (q) { return q.p && (q.r === 'L') !== side; });
          return '<tr><td>' + esc(g.g) + '</td><td>' + esc(modeName(g.mode)) + '</td><td>' + rb(s.r) + '</td><td class="' + (w ? (side ? 'lib' : 'fas') : '') + '">' + (w ? 'Won' : 'Lost') + '</td><td class="n">' + (w && g.pts ? num(g.pts) : '') + '</td><td class="sub">' + wi.map(function (q) { return pl(q.p) + (q.r === 'H' ? ' (H)' : ''); }).join(', ') + '</td><td class="sub">' + ag.map(function (q) { return pl(q.p) + (q.r === 'H' ? ' (H)' : ''); }).join(', ') + '</td></tr>';
        }).join('') + '</tbody></table></div></details>';
    }).join('');
    h = '<section class="panel"><h2>' + (both() ? 'Secret Hitler tournaments' : 'Tournaments') + '</h2>' + h + '</section>';
    h += '<section class="panel"><h2>' + (both() ? 'Secret Hitler: win rate by role' : 'Win rate by role') + '</h2><div class="scroll"><table class="dt"><thead><tr><th>Role</th><th class="n">Games</th><th class="n">Won</th><th class="n">Win rate</th></tr></thead><tbody>' +
      ['L', 'F', 'H'].map(function (r) { var a = p.roles[r] || [0, 0]; return '<tr><td>' + rb(r) + ' ' + ROLE[r] + '</td><td class="n">' + num(a[0]) + '</td><td class="n">' + num(a[1]) + '</td><td class="n">' + pc(a[0] ? a[1] / a[0] : null) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<h3>By game mode</h3><div class="scroll"><table class="dt"><thead><tr><th>Mode</th><th class="n">Games</th><th class="n">Won</th><th class="n">Win rate</th></tr></thead><tbody>' +
      Object.keys(p.modes).sort(function (a, b) { return p.modes[b][0] - p.modes[a][0]; }).map(function (k) { var a = p.modes[k]; return '<tr><td>' + esc(modeName(k)) + '</td><td class="n">' + num(a[0]) + '</td><td class="n">' + num(a[1]) + '</td><td class="n">' + pc(a[1] / a[0]) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
    var P = pairs(p.name), min = 4;
    var best = P.mt.filter(function (r) { return r[1] >= min; }).sort(function (a, b) { return b[2] / b[1] - a[2] / a[1] || b[1] - a[1]; });
    var tough = P.op.filter(function (r) { return r[1] >= min; }).sort(function (a, b) { return a[2] / a[1] - b[2] / b[1] || b[1] - a[1]; });
    var most = P.mt.slice().sort(function (a, b) { return b[1] - a[1]; });
    h += '<section class="panel">' + K.hgo(both() ? 'Secret Hitler: matchups' : 'Matchups', both() ? '' : K.vgo('h2h', 'Head to head for ' + p.name, p.name)) + '<p class="sub">Win rates need at least ' + min + ' games together.</p><div class="lbs">' +
      mini('Most games on the same side', most) + mini('Best teammates', best) + mini('Toughest opponents', tough) + '</div></section>';
    return h;
  }
  function mini(title, rows) { return '<div class="lb"><h3>' + title + '</h3><table class="dt"><tbody>' + rows.slice(0, 5).map(function (r) { return '<tr><td>' + pl(r[0]) + '</td><td class="n"><b>' + pc(r[2] / r[1]) + '</b></td><td class="n sub">' + num(r[1]) + ' games</td></tr>'; }).join('') + '</tbody></table></div>'; }
  function shBoxes(p) {
    var t = p.titles.length;
    return box(p.nt, p.nt === 1 ? 'tournament' : 'tournaments', p.avgPlace ? 'average place ' + num(p.avgPlace) : '') + box(t, t === 1 ? 'title' : 'titles', p.titles.map(tlab).join(', '), t ? '#d4a017' : '') +
      box(num(p.gp), 'games', pc(p.w / p.gp) + ' won') + box(num(p.score), 'points', '') +
      box(wr(p.roles.L) || '–', 'as Liberal', wl(p.roles.L), '#2f7fd0') + box(wr(p.roles.F) || '–', 'as Fascist', wl(p.roles.F), '#d0452f') + box(wr(p.roles.H) || '–', 'as Hitler', wl(p.roles.H), '#7a1010');
  }
  /* the profile picker: in Both mode it offers every Avalon and every Secret Hitler player */
  function pickNames() {
    var s = {}; allP().forEach(function (p) { if (p.gp >= 1) s[uni(p.name)] = 1; });
    if (both()) (K.FS().players || []).forEach(function (q) { if (q.gp >= 1) s[q.name] = 1; });
    return Object.keys(s).sort(function (a, b) { return lc(a) < lc(b) ? -1 : 1; });
  }
  function picker(me) {
    var names = pickNames(), bk = K.back();
    return (bk ? '<button type="button" class="pf-back">← Back to ' + esc(bk.lab) + '</button>' : '') + '<h2>Player profile</h2><div class="tsel"><label for="shpf-s">Player</label><input id="shpf-s" list="shpf-l" value="' + esc(me) + '" autocomplete="off" style="font:inherit;font-size:16px;min-height:44px;padding:6px 12px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--ink);min-width:220px"><datalist id="shpf-l">' + names.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist></div>';
  }
  function pickWire(inp, names) {
    if (!inp) return; names = names || pickNames();
    inp.addEventListener('change', function () { var v = inp.value.trim(), hit = names.filter(function (n) { return lc(n) === lc(v); })[0]; if (hit) { K.prof(hit); K.show(); } });
  }
  function profileSH() {
    var me = K.prof(), p = me ? pOf(both() ? shOf(me) || me : me) : null;
    if (!p) { p = allP().slice().sort(function (a, b) { return b.gp - a.gp; })[0]; K.prof(uni(p.name)); }
    var ali = (PL[p.name] && PL[p.name].old || []).filter(function (a) { return lc(a) !== lc(p.name); });
    K.body.innerHTML = '<section class="panel">' + picker(uni(p.name)) + (ali.length ? '<p class="sub pf-aka">Also played as ' + ali.map(esc).join(', ') + '</p>' : '') +
      (both() && uni(p.name) !== p.name ? '<p class="sub">Secret Hitler name: ' + esc(p.name) + '</p>' : '') + (both() ? '<p class="sub">No Avalon games under this name.</p>' : '') +
      '<div class="pf-top c4">' + shBoxes(p) + '</div></section>' + shProfileBody(p);
    pickWire(K.body.querySelector('#shpf-s'));
  }
  /* Both: an Avalon profile gets the combined counts on top and the player's Secret Hitler record under it */
  function profileBoth() {
    var me = K.prof(), b = K.body, sn = shOf(me), p = sn ? pOf(sn) : null;
    var inp = b.querySelector('#pf-s'), dl = b.querySelector('#pf-l');
    if (dl) { var have = {}; [].forEach.call(dl.options, function (o) { have[lc(o.value)] = 1; }); var add = pickNames().filter(function (n) { return !have[lc(n)]; }); dl.insertAdjacentHTML('beforeend', add.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('')); pickWire(inp, add); }
    var av = (K.FS().players || []).filter(function (q) { return q.name === me; })[0];
    var first = b.querySelector('section.panel');
    if (p && av && first) {
      var nt = Object.keys(av.byT || {}).length + p.nt, ti = (av.titles || []).length + p.titles.length, gp = av.gp + p.gp, w = av.w + p.w;
      first.insertAdjacentHTML('beforeend', '<h3 class="shg-h">Both games</h3><div class="pf-top c4">' + box(nt, 'tournaments', Object.keys(av.byT || {}).length + ' Avalon, ' + p.nt + ' Secret Hitler') + box(ti, ti === 1 ? 'title' : 'titles', (av.titles || []).length + ' Avalon, ' + p.titles.length + ' Secret Hitler', ti ? '#d4a017' : '') +
        box(num(gp), 'games', num(av.gp) + ' Avalon, ' + num(p.gp) + ' Secret Hitler') + box(pc(gp ? w / gp : null), 'won', 'Avalon ' + pc(av.gp ? av.w / av.gp : null) + ', Secret Hitler ' + pc(p.w / p.gp)) + '</div>' +
        (sn !== me ? '<p class="sub">Secret Hitler name: ' + esc(sn) + '</p>' : ''));
    }
    if (p) b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2><section class="panel"><div class="pf-top c4">' + shBoxes(p) + '</div></section>' + shProfileBody(p));
    else b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2><section class="panel"><p class="sub">No Secret Hitler games under this name' + (Object.keys(CROSS).length ? ' or a name matched to it' : '') + '.</p></section>');
  }
  /* Both: leaderboards and the players list across the two games */
  function combined() {
    var A = {}, out = [];
    (K.FS().players || []).forEach(function (q) { var k = lc(q.name); A[k] = { key: q.name, gp: q.gp, w: q.w, nt: Object.keys(q.byT || {}).length, titles: (q.titles || []).length, av: q, sh: null }; out.push(A[k]); });
    allP().forEach(function (p) { var k = lc(uni(p.name)), x = A[k]; if (!x) { x = A[k] = { key: uni(p.name), gp: 0, w: 0, nt: 0, titles: 0, av: null, sh: null }; out.push(x); } x.sh = p; x.gp += p.gp; x.w += p.w; x.nt += p.nt; x.titles += p.titles.length; });
    return out;
  }
  function bothLead() {
    var L = combined().filter(function (x) { return x.av && x.sh; });
    var B = [
      { t: 'Most tournaments', v: function (p) { return p.nt; }, fmt: String, x: function (p) { return (p.av ? Object.keys(p.av.byT || {}).length : 0) + ' + ' + p.sh.nt; } },
      { t: 'Most titles', v: function (p) { return p.titles; }, fmt: String },
      { t: 'Most games', v: function (p) { return p.gp; }, fmt: num, x: function (p) { return num(p.av.gp) + ' + ' + num(p.sh.gp); } },
      { t: 'Most wins', v: function (p) { return p.w; }, fmt: num },
      { t: 'Win rate', f: function (p) { return p.gp >= 40; }, v: function (p) { return p.w / p.gp; }, fmt: pc, x: function (p) { return num(p.gp) + ' games'; }, min: '40+ games' }
    ];
    return '<section class="panel"><h2>Both games</h2><p class="sub">Players with games in both Avalon and Secret Hitler, counting both. Names are joined where the owner matched a Secret Hitler name to an Avalon one. Role boards stay per game.</p><div class="lbs">' + B.map(function (b) { return board(b, L); }).join('') + '</div></section>';
  }
  function bothPlayers() {
    var L = combined().filter(function (x) { return x.av && x.sh && x.gp >= 10; }).sort(function (a, b) { return b.titles - a.titles || b.gp - a.gp; });
    return '<section class="panel"><h2>Both games</h2><p class="sub">Players with games in both Avalon and Secret Hitler (10 or more in all), by titles then games.</p><div class="scroll"><table class="dt"><thead><tr><th>Player</th><th class="n">Tournaments</th><th class="n">Titles</th><th class="n">Games</th><th class="n">Win rate</th><th class="n">Avalon games</th><th class="n">Avalon win rate</th><th class="n">SH games</th><th class="n">SH win rate</th></tr></thead><tbody>' +
      L.map(function (x) { return '<tr><td><button type="button" class="pl" data-pl="' + esc(x.key) + '">' + esc(x.key) + '</button></td><td class="n">' + x.nt + '</td><td class="n">' + (x.titles || '') + '</td><td class="n">' + num(x.gp) + '</td><td class="n">' + pc(x.w / x.gp) + '</td><td class="n">' + num(x.av.gp) + '</td><td class="n">' + pc(x.av.gp ? x.av.w / x.av.gp : null) + '</td><td class="n">' + num(x.sh.gp) + '</td><td class="n">' + pc(x.sh.w / x.sh.gp) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }

  /* ---- all-time views built on the odds histories (tournaments whose sheets have points for every game), and the
     Momentum, Rare streaks, Coaching and Fantasy tabs: the Avalon views, with Secret Hitler's sides ---- */
  var PF = D.pF || 0.5;
  function byN(a, b) { return T[a].n - T[b].n; }
  function HT() { return done().filter(function (id) { return T[id].hist; }).sort(byN); }
  function winIdx(t) { if (!Array.isArray(t.winner)) return t.winner; var f = t.hist ? t.hist[t.hist.length - 1][1] : null; return t.winner.slice().sort(function (a, b) { return f ? f[b] - f[a] : 0; })[0]; }
  function htRng() { var l = HT(); return l.length ? l.map(function (id) { return '#' + T[id].n; }).join(', ') : 'none'; }
  function oddsNote() { return '<p class="sub">Odds exist for the tournaments whose sheets give the points of every game: SH ' + htRng() + '.</p>'; }
  var CHM = null;
  function champsData() {
    if (CHM) return CHM; var champs = [], near = [];
    HT().forEach(function (id) {
      var t = T[id], h = t.hist, w = winIdx(t), N = t.teams.length, p = h.map(function (x) { return x[1][w]; }), pre = p.slice(0, -1), i, j;
      var lo = 0, lo1 = pre.length > 1 ? 1 : 0;
      pre.forEach(function (v, k) { if (v < pre[lo]) lo = k; if (k && v < pre[lo1]) lo1 = k; });
      var fav = 0; for (i = h.length - 1; i >= 0; i--) { var b = 0; for (j = 1; j < N; j++) if (h[i][1][j] > h[i][1][b]) b = j; if (b !== w) { fav = i + 1; break; } }
      var worst = 0; h.slice(1).forEach(function (x) { var r = 1; for (var j2 = 0; j2 < N; j2++) if (x[3][j2] > x[3][w] || (x[3][j2] === x[3][w] && x[4][j2] > x[4][w])) r++; worst = Math.max(worst, r); });
      var fin = h[h.length - 1][3], srt = fin.slice().sort(function (a, c) { return c - a; });
      champs.push({ id: id, team: t.teams[w].name, color: tcol(t, w), games: h.length - 1, p1: p, low: { k: lo, g: h[lo][0], p: pre[lo] }, lowAfterStart: { k: lo1, g: h[lo1][0], p: pre[lo1] },
        favFrom: fav < h.length ? { k: fav, g: h[fav][0] } : null, worstRank: worst, pts: fin[w], margin: srt[0] - srt[1], tiebreak: srt[0] === srt[1] });
      t.teams.forEach(function (x, k) {
        if (isWin(t, k)) return; var pk = 0; for (i = 0; i < h.length - 1; i++) if (h[i][1][k] > h[i][1][pk]) pk = i;
        near.push({ id: id, team: x.name, color: tcol(t, k), p: h[pk][1][k], g: h[pk][0], games: h.length - 1 });
      });
    });
    near.sort(function (a, b) { return b.p - a.p; });
    return (CHM = { champs: champs, near: near.slice(0, 15) });
  }
  var chL = 'grid';
  function champsHtml() {
    var CH = champsData().champs;
    if (!CH.length) return '<section class="panel"><h2>Champions and their odds</h2><p class="sub">No odds histories yet.</p></section>';
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: champions and their odds' : 'Champions and their odds') + '</h2><div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Champion</th><th class="n">Points</th><th class="n">Margin</th><th class="n">Lowest win chance</th><th class="n">After game</th><th class="n">Favourite for good from game</th><th class="n">Lowest place</th></tr></thead><tbody>' +
      CH.map(function (c) { return '<tr><td>' + tgo(c.id, 'standings', tlab(c.id)) + '</td><td>' + sw(c.color) + ' ' + esc(c.team) + '</td><td class="n">' + num(c.pts) + '</td><td class="n">' + (c.tiebreak ? 'tie (won on wins)' : num(c.margin)) + '</td><td class="n">' + pc(c.lowAfterStart.p) + '</td><td class="n">' + c.lowAfterStart.g + ' of ' + c.games + '</td><td class="n">' + (c.favFrom ? c.favFrom.g + ' of ' + c.games : '–') + '</td><td class="n">' + c.worstRank + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="sub">Lowest win chance is the lowest at any point before the final game, after game 1 (every team starts near 14.3%, one in seven). Lowest place is by points after any game. Odds exist for SH ' + htRng() + ', whose sheets give the points of every game.</p></section>' +
      '<section class="panel"><h2>Every champion\'s win chance through their tournament</h2><div class="seg2" role="group" aria-label="Layout"><button type="button" data-shl="grid" aria-pressed="' + (chL === 'grid') + '">One chart per champion</button><button type="button" data-shl="one" aria-pressed="' + (chL === 'one') + '">All on one chart</button></div>' +
      (chL === 'one' ? '<div class="fig tall"><div class="tip" hidden></div><svg role="img" aria-label="Each champion\'s win chance through the tournament"></svg></div><ul class="lg"></ul><p class="sub">Each dot marks a champion\'s lowest win chance. Hover over a line, or a name below, to pick it out; click a name to hide or show it. The dotted line is the 14.3% every team starts at.</p>'
        : '<div class="mini">' + CH.map(function (c, q) { return '<div><h3>' + sw(c.color) + tlab(c.id) + ' ' + esc(c.team) + '</h3><div class="lo">Lowest ' + (c.low.k === 0 ? pc(c.low.p) + ' at the start' : pc(c.low.p) + ' after game ' + c.low.g) + ' of ' + c.games + '</div><div class="fig" data-q="' + q + '"><div class="tip" hidden></div><svg role="img" aria-label="Win chance of ' + esc(c.team) + '"></svg></div></div>'; }).join('') + '</div><p class="sub">The dot marks each champion\'s lowest win chance; the dotted line is the 14.3% every team starts at. Hover or tap for values.</p>') + '</section>';
  }
  var chHide = {};
  function champsWire(root) {
    root.querySelectorAll('.seg2 button[data-shl]').forEach(function (bt) { bt.addEventListener('click', function () { chL = bt.getAttribute('data-shl'); K.show(); }); });
    var CH = champsData().champs; if (!CH.length) return;
    var mxl = 0; CH.forEach(function (c) { mxl = Math.max(mxl, c.p1.length); });
    var xs = []; for (var k = 0; k < mxl; k++) xs.push(String(k));
    var series = CH.map(function (c) { return { name: tlab(c.id) + ' ' + c.team, short: tlab(c.id), c: c.color, w: 2, v: c.p1.slice(), minUpTo: c.p1.length - 1, lg: 'low ' + pc(c.low.p), cc: c }; });
    var head = function (i) { return i ? 'After game ' + i : 'Before game 1'; };
    if (chL === 'one') K.chart(root.querySelector('.fig'), series, xs, 'After game', { legend: root.querySelector('.lg'), hidden: chHide, minLabels: 'focus', ref: 1 / 7,
      minText: function (se) { return se.short + ' lowest ' + pc(se.cc.low.p); }, tipHead: head });
    else {
      var draws = [];
      root.querySelectorAll('.mini .fig').forEach(function (fg) {
        var se = Object.assign({}, series[+fg.getAttribute('data-q')], { w: 2.5 });
        K.chart(fg, [se], xs.slice(0, se.v.length), '', { shared: draws, minLabels: 'all', ref: 1 / 7, yticks: [0, 0.5, 1], minText: function () { return pc(se.cc.low.p); }, tipHead: head });
      });
      var ro = new ResizeObserver(function () { draws.forEach(function (d) { d(); }); }); root.querySelectorAll('.mini svg').forEach(function (sv) { ro.observe(sv); });
    }
  }
  function nearHtml() {
    var N = champsData().near;
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: biggest favourites that did not win' : 'Biggest favourites that did not win') + '</h2><div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Team</th><th class="n">Highest win chance</th><th class="n">After game</th></tr></thead><tbody>' +
      N.map(function (c) { return '<tr><td>' + tgo(c.id, 'standings', tlab(c.id)) + '</td><td>' + sw(c.color) + ' ' + esc(c.team) + '</td><td class="n">' + pc(c.p) + '</td><td class="n">' + c.g + ' of ' + c.games + '</td></tr>'; }).join('') +
      '</tbody></table></div>' + oddsNote() + '</section>';
  }
  /* calibration and checkpoints, as cross.py makes them for Avalon */
  function aggOdds() {
    var bins = []; for (var i = 0; i < 10; i++) bins.push([0, 0, 0]);
    HT().forEach(function (id) { var t = T[id]; t.hist.slice(1, -1).forEach(function (x) { x[1].forEach(function (p, k) { var b = bins[Math.min(9, Math.floor(p * 10))]; b[0]++; b[1] += p; b[2] += isWin(t, k) ? 1 : 0; }); }); });
    var cps = [0.25, 0.5, 0.75, 0.9].map(function (fr) {
      var a = 0, b = 0, m = 0, sl = 0, sf = 0, sw0 = 0;
      HT().forEach(function (id) {
        var t = T[id], h = t.hist, x = h[Math.max(1, Math.round(fr * (h.length - 1)))], N = x[1].length, lp = 0, lf = 0, w = winIdx(t); m++;
        for (var k = 1; k < N; k++) { if (x[3][k] > x[3][lp] || (x[3][k] === x[3][lp] && x[4][k] > x[4][lp])) lp = k; if (x[1][k] > x[1][lf]) lf = k; }
        a += isWin(t, lp) ? 1 : 0; b += isWin(t, lf) ? 1 : 0; sl += x[1][lp]; sf += x[1][lf]; sw0 += x[1][w];
      });
      return { frac: fr, tournaments: m, pointsLeaderWon: a, favouriteWon: b, leaderAvg: m ? sl / m : null, favAvg: m ? sf / m : null, champAvg: m ? sw0 / m : null };
    });
    return { calibration: bins.map(function (c, k) { return { from: k / 10, to: (k + 1) / 10, n: c[0], avgPred: c[0] ? c[1] / c[0] : null, actual: c[0] ? c[2] / c[0] : null }; }), checkpoints: cps };
  }
  function holdHtml() {
    var A = aggOdds(); if (!HT().length) return '';
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: does the leader hold on?' : 'Does the leader hold on?') + '</h2><div class="scroll"><table class="dt"><thead><tr><th>Point in the tournament</th><th class="n">Points leader won</th><th class="n">Leader\'s average win chance</th><th class="n">Odds favourite won</th><th class="n">Eventual champion\'s average win chance</th></tr></thead><tbody>' +
      A.checkpoints.map(function (c) { return '<tr><td>' + Math.round(c.frac * 100) + '% of games played</td><td class="n">' + c.pointsLeaderWon + ' of ' + c.tournaments + '</td><td class="n">' + pc(c.leaderAvg) + '</td><td class="n">' + c.favouriteWon + ' of ' + c.tournaments + '</td><td class="n">' + pc(c.champAvg) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="sub">Average win chance is the odds model\'s chance of 1st place at that point, averaged over the ' + A.checkpoints[0].tournaments + ' tournaments with odds (SH ' + htRng() + ').</p></section>';
  }

  /* every team's and player's games in order (a split game's parts each count as a game, as Avalon's bullet parts do) */
  var SQ = null;
  function seqData() {
    if (SQ) return SQ; var P = {}, TM = [];
    done().slice().sort(byN).forEach(function (id) {
      var t = T[id], TT = t.teams.map(function (x, i) { return { name: x.name, color: tcol(t, i), id: id, G: [] }; });
      t.games.forEach(function (g) {
        if (!counted(g)) return;
        g.slots.forEach(function (s) {
          var x = { t: id, g: g.g, s: s.r !== 'L', w: won(s, g), r: s.r };
          if (TT[s.t]) TT[s.t].G.push(x);
          if (s.p) { var k = lc(s.p); (P[k] = P[k] || { name: s.p, G: [] }).G.push(x); }
        });
      });
      TT.forEach(function (x) { if (x.G.length) TM.push(x); });
    });
    return (SQ = { P: Object.keys(P).map(function (k) { return P[k]; }), T: TM });
  }
  var moSide = 'all';
  function momStats(team) {
    var C = {}; ['any', 'L1', 'L2', 'L3', 'W1', 'W2', 'W3'].forEach(function (k) { C[k] = { n: 0, w: 0, e: 0, v: 0 }; });
    seqData()[team ? 'T' : 'P'].forEach(function (pl0) {
      pl0.G.forEach(function (x, j) {
        if (moSide !== 'all' && (moSide === 'fas') !== x.s) return;
        var run = 0, res = null;
        for (var b = j - 1; b >= 0 && pl0.G[b].t === x.t; b--) { if (res === null) res = pl0.G[b].w; if (pl0.G[b].w !== res) break; run++; }
        if (res === null) return;
        var fair = x.s ? PF : 1 - PF, add = function (key) { var c = C[key]; c.n++; if (x.w) c.w++; c.e += fair; c.v += fair * (1 - fair); };
        add('any'); for (var k = 1; k <= Math.min(run, 3); k++) add((res ? 'W' : 'L') + k);
      });
    });
    return C;
  }
  function moRow(lab, w, e, v, n) {
    var act = w / n, ex = e / n, d = act - ex, z = v ? (w - e) / Math.sqrt(v) : 0, bw = Math.min(1, Math.abs(d) / 0.08) * 60;
    return '<td class="n"><span class="mo-v">' + pc(act) + '</span></td><td class="n">' + pc(ex) + '</td><td class="n"><span class="mo-v ' + (d > 0.005 ? 'lo' : d < -0.005 ? 'hi' : '') + '">' + (d >= 0 ? '+' : '−') + (Math.abs(d) * 100).toFixed(1) + '</span> <span class="mo-bar" style="width:' + bw.toFixed(0) + 'px;background:' + (d > 0 ? 'var(--good)' : 'var(--evil)') + '"></span></td><td class="sub">' + K.zNote(z) + '</td>';
  }
  function momTable(team) {
    var C = momStats(team), who = team ? 'Teams' : 'Players';
    var lab = { any: 'Any game (after the first of a tournament)', L1: 'After losing the last game', L2: 'After losing the last 2', L3: 'After losing the last 3', W1: 'After winning the last game', W2: 'After winning the last 2', W3: 'After winning the last 3' };
    var L2 = C.L2, hl = L2.n ? who + ' who had lost their last 2 games won the next ' + pc(L2.w / L2.n) + ' of the time, against ' + pc(L2.e / L2.n) + ' expected from the side they played. ' + K.zNote(L2.v ? (L2.w - L2.e) / Math.sqrt(L2.v) : 0) + '.' : '';
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: ' + who.toLowerCase() : who) + '</h2><p class="mo-head">' + hl + '</p><div class="scroll"><table class="dt"><thead><tr><th>Situation</th><th class="n">Games</th><th class="n">Won next</th><th class="n" title="If every player were equal: the side\'s overall win rate">Expected</th><th class="n">Difference (points)</th><th>Verdict</th></tr></thead><tbody>' +
      ['any', 'L1', 'L2', 'L3', 'W1', 'W2', 'W3'].map(function (k) { var c = C[k]; return c.n ? '<tr><td>' + lab[k] + '</td><td class="n">' + c.n + '</td>' + moRow(lab[k], c.w, c.e, c.v, c.n) + '</tr>' : ''; }).join('') + '</tbody></table></div></section>';
  }
  function momHtml() {
    var A = aggOdds();
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler momentum' : 'Momentum: does winning or losing carry over to the next game?') + '</h2><p class="sub">Every game of ' + rng() + ', in order. A run only counts within one tournament; each part of a split game counts as a game. <b>Expected</b> is the side\'s overall win rate (Fascists ' + pc(PF) + ', Liberals ' + pc(1 - PF) + '), what an average player would win.</p>' +
      '<div class="seg2" role="group" aria-label="Side in the next game"><button type="button" data-shmo="all" aria-pressed="' + (moSide === 'all') + '">Either side next</button><button type="button" data-shmo="fas" aria-pressed="' + (moSide === 'fas') + '">Fascist next</button><button type="button" data-shmo="lib" aria-pressed="' + (moSide === 'lib') + '">Liberal next</button></div></section>' +
      momTable(false) + momTable(true) + (HT().length ? K.calHtml(A).replace('<h2>How well the odds predicted winners</h2>', '<h2>' + (both() ? 'Secret Hitler: how well the odds predicted winners' : 'How well the odds predicted winners') + '</h2>').replace('</p>', ' Tournaments with odds: SH ' + htRng() + '.</p>') : '');
  }
  function momWire(root) {
    root.querySelectorAll('.seg2 button[data-shmo]').forEach(function (bt) { bt.addEventListener('click', function () { moSide = bt.getAttribute('data-shmo'); K.show(); }); });
    var sv = root.querySelector('.cal svg'); if (sv && HT().length) K.calWire(aggOdds(), sv);
  }
  /* odds vs results: a team's tournament win chance before a game against whether it won that game */
  function goData() {
    var R = [];
    HT().forEach(function (id) {
      var t = T[id], h = t.hist, at = {}, mx = h.length - 1;
      h.forEach(function (x, k) { at[String(x[0])] = k; });
      t.games.forEach(function (g) {
        if (!counted(g)) return; var k = at[baseG(g.g)]; if (!k) return; var p = h[k - 1][1];
        g.slots.forEach(function (s) {
          if (s.t === null || s.t === undefined) return; var rank = 1; p.forEach(function (v, j) { if (j !== s.t && v > p[s.t] + 1e-9) rank++; });
          R.push({ p: p[s.t], rank: rank, nt: p.length, w: won(s, g), e: s.r !== 'L' ? PF : 1 - PF, third: Math.min(2, Math.floor((k - 1) / mx * 3)) });
        });
      });
    });
    return R;
  }
  function goTable(R, groups, head) {
    return '<div class="scroll"><table class="dt"><thead><tr><th>' + head + '</th><th class="n">Team-games</th><th class="n">Won the game</th><th class="n">Expected from side</th><th class="n">Difference (points)</th><th>Verdict</th></tr></thead><tbody>' +
      groups.map(function (gr) { var S = R.filter(gr[1]); if (!S.length) return ''; var w = 0, e = 0, v = 0; S.forEach(function (x) { w += x.w ? 1 : 0; e += x.e; v += x.e * (1 - x.e); }); return '<tr><td>' + gr[0] + '</td><td class="n">' + S.length + '</td>' + moRow('', w, e, v, S.length) + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function goHtml() {
    var R = goData(); if (!R.length) return '<section class="panel"><h2>Odds vs results</h2><p class="sub">No odds history to compare yet.</p></section>';
    var B = [[0, 0.05, 'Under 5%'], [0.05, 0.1, '5 to 10%'], [0.1, 0.2, '10 to 20%'], [0.2, 0.35, '20 to 35%'], [0.35, 0.6, '35 to 60%'], [0.6, 1.01, '60% or more']];
    var rk = [1, 2, 3, 4, 5, 6, 7].map(function (r) { return [r === 1 ? 'Favourite' : r === 2 ? '2nd favourite' : K.ord(r), function (x) { return x.rank === r; }]; });
    var top = R.filter(function (x) { return x.rank === 1; }), w = 0, e = 0; top.forEach(function (x) { w += x.w ? 1 : 0; e += x.e; });
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: odds vs results' : 'Odds vs results: is a team\'s tournament win chance a sign it will win its next game?') + '</h2><p class="mo-head">The odds favourite won its next game ' + pc(w / top.length) + ' of the time (' + pc(e / top.length) + ' expected from the sides it played).</p><p class="sub">Every team-game of SH ' + htRng() + ', with the team\'s win chance just before the game. Expected is the side\'s overall win rate (Fascists ' + pc(PF) + ', Liberals ' + pc(1 - PF) + ').</p></section>' +
      '<section class="panel"><h2>By the team\'s win chance before the game</h2>' + goTable(R, B.map(function (b) { return [b[2], function (x) { return x.p >= b[0] && x.p < b[1]; }]; }), 'Tournament win chance') + '</section>' +
      '<section class="panel"><h2>By the team\'s place in the odds</h2>' + goTable(R, rk, 'Place in the odds') + '</section>' +
      '<section class="panel"><h2>Favourites only, by stage</h2>' + goTable(top, [['First third of the tournament', function (x) { return x.third === 0; }], ['Middle third', function (x) { return x.third === 1; }], ['Last third', function (x) { return x.third === 2; }]], 'Stage') + '<p class="sub">Early in a tournament the favourite is often only slightly ahead, so later stages say more about whether a strong position carries on.</p></section>';
  }
  /* rare streaks: the run least likely by chance, for every player (across tournaments) and team (within one) */
  var stCat = { 0: 'fas', 1: 'fas' }, stMode = { 0: 'win', 1: 'win' };
  var STF = {
    fas: function (x) { return { h: x.s, p: 3 / 7 }; }, lib: function (x) { return { h: !x.s, p: 4 / 7 }; },
    win: function (x) { return { h: x.w, p: x.s ? PF : 1 - PF }; }, loss: function (x) { return { h: !x.w, p: x.s ? 1 - PF : PF }; }
  };
  var STG = { side: ['fas', 'lib'], result: ['win', 'loss'] }, STN = { fas: 'Fascist side', lib: 'Liberal', win: 'wins', loss: 'losses' };
  function streaks(cat, mode, team) {
    return seqData()[team ? 'T' : 'P'].map(function (q) {
      var b = null;
      (STG[cat] || [cat]).forEach(function (c) { var S = q.G.map(STF[c]), r = mode === 'run' ? K.msRun(S) : K.msWin(S, 5, 40); if (r && (!b || r.pr < b.pr)) { b = r; b.c = c; } });
      if (!b) return null; b.who = q; b.a = q.G[b.i]; b.z = q.G[b.j]; return b;
    }).filter(Boolean).sort(function (a, b) { return a.pr - b.pr || b.n - a.n; });
  }
  function stLine(b) { return b.k === b.n ? b.n + ' in a row' : b.k + ' of ' + b.n; }
  function stAt(x, team) { return team ? 'game ' + esc(x.g) : tlab(x.t) + ' game ' + esc(x.g); }
  function stWho(b, team) { return team ? sw(b.who.color) + ' ' + esc(b.who.name) + ' <span class="sub">' + tlab(b.who.id) + '</span>' : pl(b.who.name); }
  function stSec(team) {
    var q = team ? 1 : 0, cat = stCat[q], mode = stMode[q], R = streaks(cat, mode, team).slice(0, 25);
    var hd = [['side', 'Rarest side streak (Fascist or Liberal)'], ['result', 'Rarest result streak (wins or losses)']].map(function (x) { var r = streaks(x[0], 'win', team)[0]; return r ? '<div class="ms-hl"><div class="sub">' + x[1] + '</div><div><b>' + stWho(r, team) + '</b></div><div>' + STN[r.c] + ': <b>' + stLine(r) + '</b></div><div class="sub">' + stAt(r.a, team) + ' to ' + stAt(r.z, team) + ' · <b>' + K.msOdds(r.pr) + '</b></div></div>' : ''; }).join('');
    var seg = function (lab, attr, cur, list) { return '<div class="ms-f"><span class="sub">' + lab + '</span><div class="seg2" role="group" aria-label="' + esc(lab) + '">' + list.map(function (o) { return '<button type="button" ' + attr + '="' + o[0] + '" data-q="' + q + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div></div>'; };
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler ' : '') + (team ? 'Teams: rarest streaks within a tournament' : 'Players: rarest streaks across tournaments') + '</h2><div class="ms-hls">' + hd + '</div><div class="ms-fs">' +
      seg('Sides', 'data-shc', cat, [['fas', 'Fascist side'], ['lib', 'Liberal'], ['side', 'Either side']]) + seg('Results', 'data-shc', cat, [['win', 'Wins'], ['loss', 'Losses'], ['result', 'Either result']]) +
      seg('Streak', 'data-shm', mode, [['run', 'Unbroken (e.g. 11 in a row)'], ['win', 'Any stretch (e.g. 19 of 20)']]) + '</div>' +
      '<div class="scroll"><table class="dt"><thead><tr><th class="n">#</th><th>' + (team ? 'Team' : 'Player') + '</th><th>Streak</th><th>From</th><th>To</th><th class="n">Chance</th></tr></thead><tbody>' +
      R.map(function (b, i) { return '<tr><td class="n">' + (i + 1) + '</td><td>' + stWho(b, team) + '</td><td>' + STN[b.c] + ': <b>' + stLine(b) + '</b></td><td class="sub">' + stAt(b.a, team) + '</td><td class="sub">' + stAt(b.z, team) + '</td><td class="n">' + K.msOdds(b.pr) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="sub">Chance is how likely a run at least this rare is for that one ' + (team ? 'team' : 'player') + ' by luck alone: the Fascist side is 3 of 7 seats, and it wins ' + pc(PF) + ' of games. "Any stretch" is the rarest 5 to 40 games that start and end with a hit. With this many ' + (team ? 'teams' : 'players') + ', some long odds are expected by chance.</p></section>';
  }
  function miscHtml() { return stSec(false) + stSec(true); }
  function miscWire(root) {
    root.querySelectorAll('.seg2 button[data-shc]').forEach(function (bt) { bt.addEventListener('click', function () { stCat[bt.getAttribute('data-q')] = bt.getAttribute('data-shc'); K.show(); }); });
    root.querySelectorAll('.seg2 button[data-shm]').forEach(function (bt) { bt.addEventListener('click', function () { stMode[bt.getAttribute('data-q')] = bt.getAttribute('data-shm'); K.show(); }); });
  }
  /* coaching: the coach columns of the game rows (SH #7 on) */
  function coachHtml() {
    var cps = allP().filter(function (p) { return p.coach[0] > 0; });
    var B = [
      { t: 'Most games coached', v: function (p) { return p.coach[0]; }, fmt: num, x: function (p) { return pc(p.coach[1] / p.coach[0]) + ' won'; } },
      { t: 'Most wins coached', v: function (p) { return p.coach[1]; }, fmt: num, x: function (p) { return num(p.coach[0]) + ' games'; } },
      { t: 'Best coaching win rate', f: function (p) { return p.coach[0] >= 5; }, v: function (p) { return p.coach[1] / p.coach[0]; }, fmt: pc, x: function (p) { return num(p.coach[0]) + ' games'; }, min: '5+ games' }
    ];
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: coaching' : 'Coaching') + '</h2><p class="sub">From the coach columns of the game rows (the sheets name coaches from SH #7 on). A coached game counts for the coach as a win or loss with their player; a split game\'s parts count as fractions.</p><div class="lbs">' + B.map(function (b) { return board(b, cps); }).join('') + '</div></section>' +
      '<section class="panel"><h2>' + (both() ? 'Secret Hitler: every coach' : 'Every coach') + '</h2><div class="scroll"><table class="dt"><thead><tr><th>Coach</th><th class="n">Games coached</th><th class="n">Won</th><th class="n">Win rate</th><th class="n">Own games</th><th class="n">Own win rate</th></tr></thead><tbody>' +
      cps.sort(function (a, b) { return b.coach[0] - a.coach[0]; }).map(function (p) { return '<tr><td>' + pl(p.name) + '</td><td class="n">' + num(p.coach[0]) + '</td><td class="n">' + num(p.coach[1]) + '</td><td class="n">' + pc(p.coach[1] / p.coach[0]) + '</td><td class="n">' + num(p.gp) + '</td><td class="n">' + pc(p.gp ? p.w / p.gp : null) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }
  /* fantasy: each tournament's Fantasy League tab (SH #6 on); a finish scores (entries - place) / (entries - 1), as Avalon's combined fantasy */
  var FZ = null;
  function fzData() {
    if (FZ) return FZ; var by = {};
    done().slice().sort(byN).forEach(function (id) {
      var F = T[id].fantasy; if (!F || !F.rows.length) return; var N = F.rows.length;
      F.rows.forEach(function (r) { var k = lc(r[1]), q = by[k] = by[k] || { name: r[1], e: [] }; q.e.push({ id: id, place: r[0], N: N, pts: r[5], games: r[3], team: r[2], pct: N > 1 ? (N - r[0]) / (N - 1) : 1 }); });
    });
    FZ = Object.keys(by).map(function (k) { var q = by[k]; q.n = q.e.length; q.wins = q.e.filter(function (r) { return r.place === 1; }).length; q.top3 = q.e.filter(function (r) { return r.place <= 3; }).length; q.avg = q.e.reduce(function (a, r) { return a + r.pct; }, 0) / q.n; q.gp = q.n; q.key = null; return q; });
    return FZ;
  }
  function fzName(n) { var p = pOf(n); return p ? plF(p.name) : esc(n); }
  function afantasyHtml() {
    var L = fzData(), ids = done().filter(function (id) { return T[id].fantasy && T[id].fantasy.rows.length; });
    var most = function (t, v, x) { var top = L.filter(function (q) { return v(q) > 0; }).sort(function (a, b) { return v(b) - v(a) || b.avg - a.avg; }).slice(0, 10); return '<div class="lb"><h3>' + t + '</h3><table class="dt"><tbody>' + top.map(function (q, i) { return '<tr><td class="n">' + (i + 1) + '</td><td>' + fzName(q.name) + '</td><td class="n"><b>' + num(v(q)) + '</b></td><td class="n sub">' + x(q) + '</td></tr>'; }).join('') + '</tbody></table></div>'; };
    var C = L.filter(function (q) { return q.n >= 3; }).sort(function (a, b) { return b.avg - a.avg; });
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: fantasy winners' : 'Fantasy winners') + '</h2><div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Drafter</th><th>Team</th><th class="n">Points</th><th class="n">Games</th><th class="n">% of best possible</th><th class="n">Entries</th></tr></thead><tbody>' +
      ids.map(function (id) { var F = T[id].fantasy; return F.rows.filter(function (r) { return r[0] === 1; }).map(function (r) { return '<tr><td>' + tgo(id, 'fantasy', tlab(id)) + '</td><td>' + fzName(r[1]) + '</td><td>' + esc(r[2]) + '</td><td class="n">' + num(r[5]) + '</td><td class="n">' + num(r[3]) + '</td><td class="n">' + (F.opt ? pc(r[5] / F.opt) : '') + '</td><td class="n">' + F.rows.length + '</td></tr>'; }).join(''); }).join('') +
      '</tbody></table></div><p class="sub">From each tournament sheet\'s Fantasy League tab (SH #6 on; earlier sheets have none). Best possible is the sheet\'s optimal fantasy team, where it has one.</p></section>' +
      '<section class="panel"><h2>Fantasy records</h2><div class="lbs">' + most('Most league wins', function (q) { return q.wins; }, function (q) { return q.e.filter(function (r) { return r.place === 1; }).map(function (r) { return tlab(r.id); }).join(', '); }) + most('Most top-3 finishes', function (q) { return q.top3; }, function (q) { return q.n + ' leagues'; }) + most('Most leagues played', function (q) { return q.n; }, function (q) { return pc(q.avg) + ' combined'; }) + '</div></section>' +
      '<section class="panel"><h2>Combined fantasy</h2><p class="sub">Every league a drafter entered (3 or more): a finish scores (entries − place) / (entries − 1), so 1st is 100% and last 0%, averaged.</p><div class="scroll"><table class="dt"><thead><tr><th class="n">#</th><th>Drafter</th><th class="n">Leagues</th><th class="n">Combined</th><th class="n">Wins</th><th class="n">Top 3</th><th>Best finish</th></tr></thead><tbody>' +
      C.map(function (q, i) { var b = q.e.slice().sort(function (a, c) { return c.pct - a.pct; })[0]; return '<tr><td class="n">' + (i + 1) + '</td><td>' + fzName(q.name) + '</td><td class="n">' + q.n + '</td><td class="n">' + pc(q.avg) + '</td><td class="n">' + (q.wins || '') + '</td><td class="n">' + (q.top3 || '') + '</td><td>' + K.ord(b.place) + ' <span class="sub">of ' + b.N + ', ' + tlab(b.id) + '</span></td></tr>'; }).join('') + '</tbody></table></div></section>';
  }

  /* all-time draft: how players did by the round they were drafted in (SH #10 on, where the team tabs list it) */
  function adraftHtml() {
    var R = {}, rows = [], ids = done().filter(function (id) { return T[id].draft; }).sort(byN);
    ids.forEach(function (id) {
      var t = T[id], C = tcalc(t), byp = {}; C.players.forEach(function (q) { byp[lc(q.name)] = q; });
      t.draft.forEach(function (d) { var q = byp[lc(d[1])]; if (!q) return; var k = d[3] || 0, x = R[k] = R[k] || { n: 0, gp: 0, w: 0, pts: 0 }; x.n++; x.gp += q.gp; x.w += q.w; x.pts += q.pts; rows.push({ id: id, d: d, q: q, ppg: q.gp ? q.pts / q.gp : 0 }); });
    });
    var top = rows.filter(function (r) { return r.d[3] >= 8 && r.q.gp >= 3; }).sort(function (a, b) { return b.q.pts - a.q.pts || b.ppg - a.ppg; }).slice(0, 15);
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler draft: points and games by round' : 'Draft: points and games by round') + '</h2><p class="sub">SH ' + ids.map(function (id) { return '#' + T[id].n; }).join(', ') + ', from the draft rounds or picks in each team\'s tab. Points are the sheet\'s personal scores.</p><div class="scroll"><table class="dt"><thead><tr><th>Round</th><th class="n">Players</th><th class="n">Games each</th><th class="n">Win rate</th><th class="n">Points each</th><th class="n">Points per game</th></tr></thead><tbody>' +
      Object.keys(R).sort(function (a, b) { return a - b; }).map(function (k) { var x = R[k]; return '<tr><td>' + (+k ? 'Round ' + k : 'Captains') + '</td><td class="n">' + x.n + '</td><td class="n">' + (x.gp / x.n).toFixed(1) + '</td><td class="n">' + pc(x.gp ? x.w / x.gp : null) + '</td><td class="n">' + (x.pts / x.n).toFixed(1) + '</td><td class="n">' + (x.gp ? (x.pts / x.gp).toFixed(2) : '') + '</td></tr>'; }).join('') + '</tbody></table></div></section>' +
      '<section class="panel"><h2>Late picks that paid off</h2><p class="sub">Players drafted in round 8 or later (3 or more games), by points.</p><div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Player</th><th class="n">Round</th><th class="n">Pick</th><th class="n">Games</th><th class="n">Win rate</th><th class="n">Points</th></tr></thead><tbody>' +
      top.map(function (r) { return '<tr><td>' + tgo(r.id, 'draft', tlab(r.id)) + '</td><td>' + plF(r.d[1]) + '</td><td class="n">' + r.d[3] + '</td><td class="n">' + r.d[0] + '</td><td class="n">' + num(r.q.gp) + '</td><td class="n">' + pc(r.q.w / r.q.gp) + '</td><td class="n">' + num(r.q.pts) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }
  var VIEWS = { hof: hofHtml, tourns: tournsHtml, teams: teamsHtml, lead: leadHtml, aplayers: playersHtml, overall: function () { return overallHtml() + holdHtml(); }, modes: modesHtml,
    champs: champsHtml, near: nearHtml, momentum: momHtml, gameodds: goHtml, misc: miscHtml, coach: coachHtml, afantasy: afantasyHtml, adraft: adraftHtml };
  var WIRE = { champs: champsWire, momentum: momWire, misc: miscWire };
  var SH = window.__SH = {
    ready: false,
    init: function (k) { K = k; SH.ready = true; },
    ids: function () { return IDS; },
    title: function (id) { var t = T[id]; return (t && t.title) || 'Secret Hitler Tournament #' + String(id).slice(2); },
    tabs: function (id) {
      /* the same tabs, in the same order, as an Avalon tournament (and the live Avalon #14 page) */
      var t = T[id] || {}, l = [['standings', 'Standings'], ['odds', 'Finishing odds'], ['tstats', 'Team statistics'], ['players', 'Player statistics'], ['games', 'Results']];
      if (t.fantasy && t.fantasy.rows.length) l.push(['fantasy', 'Fantasy standings']);
      if (t.draft && t.draft.length) l.push(['draft', 'Draft']);
      if (t.gs) l.push(['scoring', 'Scoring']);
      return l;
    },
    tourn: function (id, view) { if (T[id]) tourn(id, view); },
    /* Secret Hitler on its own: every all-time tab */
    allTime: function (view) {
      PLC = null;
      if (view === 'profile') return profileSH();
      if (view === 'h2h') { K.body.innerHTML = h2hHtml(K.h2h()); K.h2h(h2hS); h2hWire(function (v) { K.h2h(v); }); return; }
      K.body.innerHTML = (VIEWS[view] || hofHtml)();
      if (WIRE[view]) WIRE[view](K.body);
    },
    /* Both: does Secret Hitler draw this whole view? (the profile of a player with no Avalon games) */
    owns: function (view) {
      if (view !== 'profile') return false;
      var me = K.prof(); if (!me) return false;
      var av = (K.FS().players || []).some(function (q) { return q.name === me; });
      return !av && !!shOf(me);
    },
    /* Both: add Secret Hitler to the Avalon view just drawn */
    both: function (view) {
      PLC = null;
      var b = K.body;
      if (view === 'profile') return profileBoth();
      if (view === 'lead') { b.insertAdjacentHTML('afterbegin', bothLead()); b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2>' + leadHtml()); return; }
      if (view === 'aplayers') { b.insertAdjacentHTML('afterbegin', bothPlayers()); b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2>' + playersHtml()); return; }
      if (view === 'h2h') {
        var me = K.h2h(), sn = me ? shOf(me) : null;
        b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2>' + h2hHtml(sn || h2hS));
        h2hWire(function (v) { h2hS = v; }); return;
      }
      if (VIEWS[view] && view !== 'modes') {
        b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2><div class="sh-sec">' + VIEWS[view]() + '</div>');
        if (WIRE[view]) WIRE[view](b.lastElementChild);
      }
    }
  };
})();
