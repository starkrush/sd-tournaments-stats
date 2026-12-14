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
  function pl(n, label) { return n ? '<button type="button" class="pl" data-pl="' + esc(uni(n)) + '">' + esc(label || n) + '</button>' : ''; }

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
    if (t.mvp) b.push('MVP <b>' + pl(t.mvp) + '</b>'); if (t.darkHorse) b.push('Dark Horse <b>' + pl(t.darkHorse) + '</b>');
    return b.length ? '<p class="sub">' + b.join(' · ') + '</p>' : '';
  }
  function champ(t) { var w = t.teams.map(function (x, i) { return i; }).filter(function (i) { return isWin(t, i); }); return w.length ? w.map(function (i) { return sw(tcol(t, i)) + ' ' + esc(t.teams[i].name); }).join(' and ') + (w.length > 1 ? ' <span class="sub">(shared)</span>' : '') : '<span class="sub">in progress</span>'; }
  function tgo(id, v, lab) { return K.tgo(id, v, lab); }
  function gameCount(t) { var s = {}; t.games.forEach(function (g) { s[baseG(g.g)] = 1; }); return Object.keys(s).length; }

  function tourn(id, view) {
    var t = T[id], body = K.body, n = t.teams.length, C;
    if (view === 'standings') {
      var h = '<section class="panel"><h2>Final standings</h2>' + info(t) + '<div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Team</th><th class="n">Points</th><th class="n">Game wins</th><th class="n">Deductions</th><th>Players</th></tr></thead><tbody>' +
        order(t).map(function (i) { var x = t.teams[i]; return '<tr' + (isWin(t, i) ? ' class="champ"' : '') + '><td>' + (x.place || '') + '</td><td style="white-space:nowrap">' + sw(tcol(t, i)) + ' ' + esc(x.name) + '</td><td class="n">' + num(x.pts) + '</td><td class="n">' + num(x.wins) + '</td><td class="n">' + (x.ded ? num(x.ded) : '') + '</td><td class="sub">' + (x.roster || []).map(function (r) { return pl(r); }).join(', ') + '</td></tr>'; }).join('') +
        '</tbody></table></div><p class="sub">Points, wins and deductions from the tournament\'s sheet. Each game has one player from every team: four Liberals, two Fascists and Hitler.</p></section>';
      var hist = t.hist && t.hist.length > 1 ? t.hist : null, mode = K.mode(), pts = null;
      if (!hist) {
        /* no odds history: each team's points after every game, from the game rows (before any deductions) */
        var by = [], idx = {}, run = t.teams.map(function () { return 0; });
        t.games.forEach(function (g) { var k = baseG(g.g); if (idx[k] === undefined) { idx[k] = by.length; by.push([]); } by[idx[k]].push(g); });
        if (t.games.length && t.games.every(function (g) { return g.pts || !counted(g); })) pts = [{ g: 0, v: run.slice() }].concat(by.map(function (gs, j) { gs.forEach(function (g) { g.slots.forEach(function (s) { if (counted(g) && won(s, g) && run[s.t] !== undefined) run[s.t] += gpts(g); }); }); return { g: baseG(gs[0].g), v: run.slice() }; }));
      }
      if (hist) h += '<section class="panel"><h2>Odds by game</h2><div class="seg2" role="group" aria-label="Show"><button type="button" data-m="p1" aria-pressed="' + (mode === 'p1') + '">Win</button><button type="button" data-m="p3" aria-pressed="' + (mode === 'p3') + '">Top 3</button><button type="button" data-m="pts" aria-pressed="' + (mode === 'pts') + '">Points</button></div>';
      else if (pts) h += '<section class="panel"><h2>Points by game</h2>';
      if (hist || pts) h += '<div class="fig"><div class="tip" hidden></div><svg role="img" aria-label="Each team\'s ' + (hist ? 'odds' : 'points') + ' after every game"></svg></div><ul class="lg"></ul><p class="sub">' + (hist ? '' : 'Points from the game rows, before deductions. ') + 'Hover or tap the chart for each team\'s value; click a team to hide or show it.</p></section>';
      body.innerHTML = h;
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
      var h2 = '<section class="panel"><h2>Results</h2><p class="sub">Each team\'s player, their role (' + rb('L') + ' Liberal, ' + rb('F') + ' Fascist, ' + rb('H') + ' Hitler) and the points the game was worth. Highlighted cells won. Split games show each part, worth its fraction of a game.</p><div class="scroll"><table class="dt gt"><thead><tr><th>Game</th><th>Mode</th><th>Winner</th>' +
        t.teams.map(function (x, i) { return '<th>' + sw(tcol(t, i)) + ' ' + esc(x.name) + '</th>'; }).join('') + '</tr></thead><tbody>';
      t.games.forEach(function (g) {
        var cells = t.teams.map(function () { return '<td></td>'; });
        g.slots.forEach(function (s) { cells[s.t] = '<td' + (won(s, g) ? ' class="w"' : '') + '>' + pl(s.p) + ' ' + rb(s.r) + (s.coach ? '<br><span class="sub">coached by ' + String(s.coach).split(/\s*[\/&]\s*/).map(function (c) { return pl(c); }).join(' / ') + '</span>' : '') + '</td>'; });
        h2 += '<tr><td>' + esc(g.g) + (val(g) < 1 ? ' <span class="sh-split">(' + num(val(g)) + ')</span>' : '') + (g.bonus ? ' <span class="sh-split">(bonus, not counted)</span>' : '') + '</td><td>' + esc(modeName(g.mode)) + (g.pts ? ' <span class="sub">' + num(g.pts) + ' pts</span>' : '') + '</td><td class="' + (g.win === 'L' ? 'lib' : 'fas') + '">' + (g.win === 'L' ? 'Liberals' : 'Fascists') + (g.method ? '<br><span class="sub">' + esc(g.method) + '</span>' : '') + '</td>' + cells.join('') + '</tr>';
      });
      body.innerHTML = h2 + '</tbody></table></div></section>';
    } else if (view === 'tstats') {
      C = tcalc(t);
      var h3 = '<section class="panel"><h2>Team statistics</h2><p class="sub">Win–loss as each role; a split game\'s parts count as fractions.</p><div class="scroll"><table class="dt"><thead><tr><th>Team</th><th class="n">Games</th><th class="n">Win rate</th><th class="n">As Liberal</th><th class="n">Rate</th><th class="n">As Fascist</th><th class="n">Rate</th><th class="n">As Hitler</th><th class="n">Rate</th></tr></thead><tbody>' +
        order(t).map(function (i) { var x = C.teams[i], tm = t.teams[i]; return '<tr><td>' + sw(tcol(t, i)) + ' ' + esc(tm.name) + '</td><td class="n">' + num(x.gp) + '</td><td class="n">' + pc(x.gp ? x.w / x.gp : null) + '</td>' + ['L', 'F', 'H'].map(function (r) { return '<td class="n">' + wl(x.roles[r]) + '</td><td class="n">' + wr(x.roles[r]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></section>';
      h3 += '<section class="panel"><h2>Liberal wins by game mode</h2><div class="scroll"><table class="dt"><thead><tr><th>Mode</th><th class="n">Games</th><th class="n">Liberal wins</th><th class="n">Liberal win rate</th></tr></thead><tbody>' +
        Object.keys(C.modes).sort(function (a, b) { return C.modes[b][0] - C.modes[a][0]; }).map(function (k) { var y = C.modes[k]; return '<tr><td>' + esc(modeName(k)) + '</td><td class="n">' + num(y[0]) + '</td><td class="n">' + num(y[1]) + '</td><td class="n">' + pc(y[1] / y[0]) + '</td></tr>'; }).join('') +
        '<tr><th>All</th><td class="n">' + num(C.lib[0]) + '</td><td class="n">' + num(C.lib[1]) + '</td><td class="n">' + pc(C.lib[0] ? C.lib[1] / C.lib[0] : null) + '</td></tr></tbody></table></div>' +
        (Object.keys(C.meth).length ? '<h3>How games were won</h3><p>' + Object.keys(C.meth).sort(function (a, b) { return C.meth[b] - C.meth[a]; }).map(function (k) { return esc(k) + ' ' + num(C.meth[k]); }).join(' · ') + '</p>' : '') + '</section>';
      body.innerHTML = h3;
    } else if (view === 'players') {
      C = tcalc(t);
      var ps = C.players.sort(function (a, b) { return b.pts - a.pts || b.w - a.w || b.gp - a.gp; });
      body.innerHTML = '<section class="panel">' + K.hgo('Player statistics', K.vgo('aplayers', 'All-time players')) + '<p class="sub">From the game rows: games, win rate and win–loss as each role. Points are the sheet\'s personal score.</p><div class="scroll"><table class="dt"><thead><tr><th>Player</th><th>Team</th><th class="n">Games</th><th class="n">Win rate</th><th class="n">Liberal</th><th class="n">Fascist</th><th class="n">Hitler</th><th class="n">Points</th></tr></thead><tbody>' +
        ps.map(function (p) { var tm = t.teams[p.t] || {}; return '<tr><td>' + pl(p.name) + '</td><td>' + (tm.name ? sw(tcol(t, p.t)) + ' ' + esc(tm.name) : '') + '</td><td class="n">' + num(p.gp) + '</td><td class="n">' + pc(p.gp ? p.w / p.gp : null) + '</td><td class="n">' + wl(p.roles.L) + '</td><td class="n">' + wl(p.roles.F) + '</td><td class="n">' + wl(p.roles.H) + '</td><td class="n">' + num(p.pts) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
    }
  }

  /* ---- all-time ---- */
  function done() { return IDS.filter(function (id) { return T[id].complete !== false; }); }
  function rng() { var d = done().map(function (id) { return T[id].n; }).sort(function (a, b) { return a - b; }); return d.length ? 'SH #' + d[0] + ' to #' + d[d.length - 1] : 'no finished tournaments'; }
  function hofHtml() {
    return '<section class="panel"><h2>' + (both() ? 'Secret Hitler: Hall of Fame' : 'Hall of Fame') + '</h2><p class="sub">Champions, MVP and Dark Horse from the Secret Hitler global sheet.</p><div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Dates</th><th>Champion</th><th>MVP</th><th>Dark Horse</th><th>Organised by</th></tr></thead><tbody>' +
      IDS.map(function (id) { var t = T[id]; return '<tr><td>' + tgo(id, 'standings', tlab(id)) + '</td><td class="sub">' + esc(t.dates || '') + '</td><td>' + champ(t) + '</td><td>' + pl(t.mvp) + '</td><td>' + pl(t.darkHorse) + '</td><td>' + esc(t.org || '') + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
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

  var VIEWS = { hof: hofHtml, tourns: tournsHtml, teams: teamsHtml, lead: leadHtml, aplayers: playersHtml, overall: overallHtml, modes: modesHtml };
  var SH = window.__SH = {
    ready: false,
    init: function (k) { K = k; SH.ready = true; },
    ids: function () { return IDS; },
    title: function (id) { var t = T[id]; return (t && t.title) || 'Secret Hitler Tournament #' + String(id).slice(2); },
    tabs: function () { return [['standings', 'Standings'], ['games', 'Results'], ['tstats', 'Team statistics'], ['players', 'Player statistics']]; },
    tourn: function (id, view) { if (T[id]) tourn(id, view); },
    /* Secret Hitler on its own: every all-time tab */
    allTime: function (view) {
      if (view === 'profile') return profileSH();
      if (view === 'h2h') { K.body.innerHTML = h2hHtml(K.h2h()); K.h2h(h2hS); h2hWire(function (v) { K.h2h(v); }); return; }
      K.body.innerHTML = (VIEWS[view] || hofHtml)();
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
      var b = K.body;
      if (view === 'profile') return profileBoth();
      if (view === 'lead') { b.insertAdjacentHTML('afterbegin', bothLead()); b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2>' + leadHtml()); return; }
      if (view === 'aplayers') { b.insertAdjacentHTML('afterbegin', bothPlayers()); b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2>' + playersHtml()); return; }
      if (view === 'h2h') {
        var me = K.h2h(), sn = me ? shOf(me) : null;
        b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2>' + h2hHtml(sn || h2hS));
        h2hWire(function (v) { h2hS = v; }); return;
      }
      if (VIEWS[view] && view !== 'modes') b.insertAdjacentHTML('beforeend', '<h2 class="shg-h">Secret Hitler</h2>' + VIEWS[view]());
    }
  };
})();
