
(function () {
  'use strict';
  var SHEET_ID = '1QRfhJoDe7C7FhELC0AoidxfHGOUAcZU0JQITPm933xM';
  var XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  var VIEWS = ['standings', 'odds', 'games', 'players', 'stats', 'fantasy', 'fodds', 'modds', 'draft', 'rules'];
  var SPY_ROLES = /^(morgana|assassin|mordred|oberon|minion|spy|minion of mordred)$/i;
  var T = null, srcNote = '', cur = '';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n1(x) { return x === null || x === undefined ? '' : String(Math.round(x * 100) / 100); }
  function pct(x) { return Math.round(x * 1000) / 10 + '%'; }
  function O() { return window.__odds || {}; }
  function chip(t) { var c = (O().TCOL || [])[t] || '#888', e = (O().TEDGE || [])[t]; return '<span class="chip2" style="background:' + c + (e ? ';box-shadow:0 0 0 1px ' + e : '') + '"></span>'; }
  function teamIdx(name) { for (var i = 0; i < T.teams.length; i++) if (T.teams[i].name === name) return i; return -1; }
  function when(ts) {
    if (!ts) return '';
    var o = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' };
    if (tz === 'utc') o.timeZone = 'UTC';
    return new Date(ts * 1000).toLocaleString(undefined, o) + (tz === 'utc' ? ' UTC' : '');
  }
  function typeName(code) { for (var i = 0; i < T.types.length; i++) if (T.types[i].code === code) return T.types[i].name; return code; }

  /* ---------- tabs ---------- */
  function route() {
    var v = location.hash.replace('#', '');
    if (VIEWS.indexOf(v) < 0) v = cur || 'standings';
    cur = v;
    VIEWS.forEach(function (k) {
      $('view-' + k).hidden = k !== v;
      var a = $('tab-' + k); if (v === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (v === 'odds') window.dispatchEvent(new Event('resize'));
    else render(v);
  }
  window.addEventListener('hashchange', route);
  /* Switch tabs directly too, in case the viewer's frame does not pass the hash change on. */
  VIEWS.forEach(function (k) {
    $('tab-' + k).addEventListener('click', function (e) {
      e.preventDefault();
      try { history.replaceState(null, '', '#' + k); } catch (er) { try { location.hash = k; } catch (er2) {} }
      cur = k; route();
    });
  });

  /* ---------- sides ---------- */
  /* Which side each team was on: by role where the roles give exactly two spies, else by who scored. */
  function sides(g) {
    var byRole = g.slots.map(function (s) { return SPY_ROLES.test(s.role) ? 'spy' : (s.role ? 'res' : ''); });
    if (byRole.filter(function (x) { return x === 'spy'; }).length === 2) return byRole;
    if (!g.winner) return byRole;
    var w = g.winner === 'Spies' ? 'spy' : 'res', l = w === 'spy' ? 'res' : 'spy';
    return g.slots.map(function (s) { return s.role ? ((s.pts || 0) > 0 ? w : l) : ''; });
  }
  function played(g) { return !!g.winner; }

  /* ---------- standings ---------- */
  var SIDE_ROLES = {
    res: [['Merlin', /^merlin$/i], ['Percival', /^perciv/i], ['VT', /^(resistance|vt|loyal)/i], ['Melron', /^melron$/i], ['Moregano', /^moregano$/i]],
    spy: [['Assassin', /^assassin$/i], ['Morgana', /^morgana$/i]]
  };
  function roleKey(role, side) {
    var list = SIDE_ROLES[side] || [];
    for (var i = 0; i < list.length; i++) if (list[i][1].test(role)) return list[i][0];
    return role;
  }
  function teamStats() {
    var st = T.teams.map(function () { return { gp: 0, res: 0, resW: 0, spy: 0, spyW: 0, roles: {}, pded: 0 }; });
    T.games.forEach(function (g) {
      if (!played(g)) return;
      var sd = sides(g);
      g.slots.forEach(function (s, t) {
        if (!s.role || !sd[t]) return;
        var x = st[t], won = (sd[t] === 'spy') === (g.winner === 'Spies'), k = sd[t] + '|' + roleKey(s.role, sd[t]);
        x.gp++;
        var r = x.roles[k] || (x.roles[k] = { n: 0, w: 0 }); r.n++; if (won) r.w++;
        if (sd[t] === 'spy') { x.spy++; if (won) x.spyW++; } else { x.res++; if (won) x.resW++; }
      });
    });
    T.players.forEach(function (p) { var i = teamIdx(p.team); if (i >= 0) st[i].pded += p.dp || 0; });
    return st;
  }
  /* A win rate, led by the percentage on a colour that runs red (low) to green (high), then the count. */
  function cnt(n, w) {
    if (!n) return '<span class="sub2">–</span>';
    var r = w / n, d = r - 0.5, a = Math.round(Math.min(1, Math.abs(d) * 2) * 42 + 4);
    return '<span class="hm" style="background:color-mix(in srgb, ' + (d >= 0 ? '#2FA866' : '#E0484E') + ' ' + a + '%, transparent)">' + Math.round(100 * r) + '%</span> <span class="sub2">(' + n1(Math.round(w * 100) / 100) + ' of ' + n + ')</span>';
  }
  function trTeam(t) { return t >= 0 ? ' class="tmrow tm' + t + '"' : ''; }
  function ded(v) { return v ? '<span class="ded">' + n1(v) + '</span>' : '<span class="sub2">0</span>'; }
  /* ---------- statistics ---------- */
  var TYPE_ORDER = ['R', 'S', 'S+', 'V', 'V+', 'B', 'B+', 'A', 'A+', 'D', 'D+', 'N', 'C'];
  function renderStats() {
    var st = teamStats(), h = '';
    var types = T.types.slice().sort(function (a, b) { var i = TYPE_ORDER.indexOf(a.code), j = TYPE_ORDER.indexOf(b.code); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
    var by = {}; types.forEach(function (tp) { by[tp.code] = { n: 0, spy: 0, left: 0, tm: T.teams.map(function () { return { n: 0, w: 0 }; }) }; });
    T.games.forEach(function (g) {
      var x = by[g.type]; if (!x) return;
      if (!played(g)) { x.left++; return; }
      x.n++; if (g.winner === 'Spies') x.spy++;
      var sd = sides(g);
      g.slots.forEach(function (sl, t) { if (!sl.role || !sd[t]) return; var y = x.tm[t]; y.n++; if ((sd[t] === 'spy') === (g.winner === 'Spies')) y.w++; });
    });
    function tname(tp) { return esc(tp.name || tp.code); }
    /* roles played, with win rates, resistance then spies */
    h += '<section class="panel"><h2>Team win rate by role</h2><p class="sub">Games each team has played in each role, with its win rate in brackets. Each bullet round counts as its own game.</p><div class="scroll"><table class="dt roles"><thead><tr><th>Role</th>';
    T.teams.forEach(function (tm, t) { h += '<th class="r">' + chip(t) + esc(tm.name.replace(/^\S+\s+/, '')) + '</th>'; });
    h += '</tr></thead><tbody>';
    [['res', 'All resistance', 'res', 'resW'], ['spy', 'All spies', 'spy', 'spyW']].forEach(function (sec) {
      var side = sec[0], extra = {};
      st.forEach(function (x) { for (var k in x.roles) if (k.indexOf(side + '|') === 0) extra[k.slice(side.length + 1)] = 1; });
      var names = SIDE_ROLES[side].map(function (r) { return r[0]; });
      Object.keys(extra).forEach(function (k) { if (names.indexOf(k) < 0) names.push(k); });
      h += '<tr class="sec ' + side + '"><th scope="row">' + sec[1] + '</th>' + st.map(function (x) { return '<td class="r"><b>' + cnt(x[sec[2]], x[sec[3]]) + '</b></td>'; }).join('') + '</tr>';
      names.forEach(function (nm) {
        h += '<tr class="' + side + '"><th scope="row" class="rl">' + esc(nm) + '</th>' + st.map(function (x) { var r = x.roles[side + '|' + nm]; return '<td class="r">' + (r ? cnt(r.n, r.w) : '<span class="sub2">0</span>') + '</td>'; }).join('') + '</tr>';
      });
    });
    h += '</tbody></table></div></section>';

    h += '<section class="panel"><h2>Team win rate by game type</h2><p class="sub">Games each team has played of each type, with its win rate in brackets. Each bullet round counts as its own game.</p><div class="scroll"><table class="dt roles"><thead><tr><th>Game type</th>';
    T.teams.forEach(function (tm, t) { h += '<th class="r">' + chip(t) + esc(tm.name.replace(/^\S+\s+/, '')) + '</th>'; });
    h += '</tr></thead><tbody>';
    types.forEach(function (tp) {
      var x = by[tp.code]; if (!x.n) return;
      h += '<tr><th scope="row">' + tname(tp) + '</th>' + x.tm.map(function (y) { return '<td class="r">' + cnt(y.n, y.w) + '</td>'; }).join('') + '</tr>';
    });
    h += '</tbody></table></div></section>';
    h += '<section class="panel"><h2>Win rate by game type</h2><p class="sub">Which side won each type of game so far. Each bullet round counts as its own game.</p><div class="scroll"><table class="dt gtypes"><thead><tr><th>Game type</th><th class="r">Points</th><th class="r">Played</th><th class="r">Still to play</th><th class="r">Resistance won</th><th class="r">Spies won</th></tr></thead><tbody>';
    var tn = 0, ts = 0, tl = 0;
    types.forEach(function (tp) {
      var x = by[tp.code]; tn += x.n; ts += x.spy; tl += x.left;
      if (!x.n && !x.left) return;
      h += '<tr' + (x.n ? '' : ' class="muted"') + '><th scope="row">' + tname(tp) + '</th><td class="r">' + (BTAB[tp.code] ? BTAB[tp.code].slice(1).join('/') : n1(tp.pts)) + '</td><td class="r">' + x.n + '</td><td class="r">' + x.left + '</td>' +
        '<td class="r">' + (x.n ? cnt(x.n, x.n - x.spy) : '<span class="sub2">–</span>') + '</td><td class="r">' + (x.n ? cnt(x.n, x.spy) : '<span class="sub2">–</span>') + '</td></tr>';
    });
    h += '<tr class="tot"><th scope="row">All games</th><td></td><td class="r"><b>' + tn + '</b></td><td class="r"><b>' + tl + '</b></td><td class="r"><b>' + cnt(tn, tn - ts) + '</b></td><td class="r"><b>' + cnt(tn, ts) + '</b></td></tr>';
    h += '</tbody></table></div></section>';
    $('view-stats').innerHTML = h;
  }
  function renderStandings() {
    playerMeta();
    var st = teamStats(), order = T.teams.map(function (t, i) { return i; }).sort(function (a, b) { return (T.teams[b].pts - T.teams[a].pts) || (T.teams[b].wins - T.teams[a].wins); });
    var pl = T.games.filter(played), spyW = pl.filter(function (g) { return g.winner === 'Spies'; }).length;
    var left = T.games.filter(function (g) { return !played(g); }).length, td = T.teamDed || [0, 0, 0, 0, 0, 0];
    var h = '<div class="cards3">' +
      '<div class="stat"><div class="k">Games played</div><div class="v">' + pl.length + '</div><div class="sub2">' + left + ' still to play</div></div>' +
      '<div class="stat"><div class="k">Spies have won</div><div class="v spy-c">' + (pl.length ? pct(spyW / pl.length) : '–') + '</div><div class="sub2">' + spyW + ' of ' + pl.length + ' games, counting each bullet game</div></div>' +
      (T.pointsRemaining !== null ? '<div class="stat"><div class="k">Points still to play</div><div class="v">' + n1(T.pointsRemaining) + '</div><div class="sub2">as the sheet counts them</div></div>' : '') +
      '</div>';
    h += '<section class="panel"><h2>Standings</h2><p class="sub">Ties on points are broken by wins. Points already include deductions. Personal deductions are given to players; team deductions are entered under the main scoreboard.</p><div class="scroll"><table class="dt"><thead><tr>' +
      '<th>#</th><th>Team</th><th class="r">Points</th><th class="r">Wins</th><th class="r">As resistance</th><th class="r">As spies</th><th class="r">Personal deductions</th><th class="r">Team deductions</th></tr></thead><tbody>';
    order.forEach(function (t, k) {
      var tm = T.teams[t], x = st[t];
      h += '<tr' + trTeam(t) + '><td class="sub2">' + (k + 1) + '</td><td class="tname">' + chip(t) + esc(tm.name) + '</td><td class="r"><b>' + n1(tm.pts) + '</b></td><td class="r">' + n1(tm.wins) + '</td>' +
        '<td class="r">' + x.resW + ' of ' + x.res + ' won</td><td class="r">' + x.spyW + ' of ' + x.spy + ' won</td><td class="r">' + ded(x.pded) + '</td><td class="r">' + ded(td[t]) + '</td></tr>';
    });
    h += '</tbody></table></div></section>';

    /* rosters, laid out like the sheet: one column pair per team */
    var depth = 0; T.teams.forEach(function (tm) { depth = Math.max(depth, tm.roster.length); });
    h += '<section class="panel"><h2>Rosters</h2><p class="sub">Every player on each team with games played. Alphabetical is the sheet\'s order: captain, vice-captain, then the rest A to Z.</p>' + orderSeg('st-ro') + '<div class="scroll"><table class="dt roster"><thead><tr>';
    T.teams.forEach(function (tm, t) { h += '<th colspan="2">' + chip(t) + esc(tm.name) + '</th>'; });
    h += '</tr></thead><tbody>';
    for (var i = 0; i < depth; i++) {
      h += '<tr>' + T.teams.map(function (tm) { var p = rosterOrder(tm.roster)[i]; return p ? '<td>' + nameTag(p.player) + '</td><td class="r gp">' + n1(p.gp) + '</td>' : '<td></td><td></td>'; }).join('') + '</tr>';
    }
    h += '</tbody></table></div></section>';
    $('view-standings').innerHTML = h;
    bindOrderSeg('st-ro', renderStandings);
  }

  /* ---------- games ---------- */
  var gTeam = -1, gShow = 'all', gPlayer = '';
  var tz = 'local';
  try { if (localStorage.getItem('avalon-tz') === 'utc') tz = 'utc'; } catch (e) {}
  function allPlayers() {
    var seen = {}, list = [];
    T.games.forEach(function (g) { g.slots.forEach(function (s) { if (s.player && !seen[s.player.toLowerCase()]) { seen[s.player.toLowerCase()] = 1; list.push(s.player); } }); });
    return list.sort(function (a, b) { return a.toLowerCase().localeCompare(b.toLowerCase()); });
  }
  function renderGames() {
    var now = Date.now() / 1000, nextIdx = -1, pq = gPlayer.toLowerCase();
    T.games.forEach(function (g, i) { if (nextIdx < 0 && !played(g)) nextIdx = i; });
    var h = '<section class="panel"><h2>Games</h2><p class="sub">Every game with each team\'s player, role and points. Highlighted cells won.</p>' +
      '<div class="filters"><label class="sr" for="g-team">Team</label><select class="in" id="g-team"><option value="-1">All teams</option>' +
      T.teams.map(function (tm, t) { return '<option value="' + t + '"' + (gTeam === t ? ' selected' : '') + '>' + esc(tm.name) + '</option>'; }).join('') + '</select>' +
      '<label class="sr" for="g-player">Player</label><select class="in" id="g-player"><option value="">All players</option>' +
      allPlayers().map(function (p) { return '<option' + (p.toLowerCase() === pq ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
      '<label class="sr" for="g-show">Which games</label><select class="in" id="g-show">' +
      [['all', 'All games'], ['played', 'Played'], ['todo', 'Still to play']].map(function (o) { return '<option value="' + o[0] + '"' + (gShow === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      '</div>' +
      '<div class="scroll"><table class="dt gtab"><thead><tr><th class="c0">Game</th><th>Result</th>';
    T.teams.forEach(function (tm, t) { if (gTeam < 0 || gTeam === t) h += '<th class="slot">' + chip(t) + esc(tm.name) + '</th>'; });
    h += '</tr></thead><tbody>';
    var shown = 0;
    T.games.forEach(function (g, i) {
      if (gShow === 'played' && !played(g)) return;
      if (gShow === 'todo' && played(g)) return;
      if (pq && !g.slots.some(function (s, t) { return s.player.toLowerCase() === pq && (gTeam < 0 || gTeam === t); })) return;
      shown++;
      var sd = sides(g), res = played(g)
        ? '<span class="badge ' + (g.winner === 'Spies' ? 'spy' : 'res') + '">' + esc(g.winner) + ' won</span>'
        : '<span class="badge up">' + (g.at && g.at < now ? 'Awaiting result' : 'To play') + '</span>';
      h += '<tr' + (i === nextIdx && !pq ? ' class="next"' : '') + '><td class="c0"><div class="gl1">' + esc(g.label) + ' · ' + esc(typeName(g.type)) + '</div><div class="sub2">' + esc(when(g.at)) + '</div></td><td>' + res + '</td>';
      g.slots.forEach(function (s, t) {
        if (gTeam >= 0 && gTeam !== t) return;
        var won = played(g) && (sd[t] === 'spy') === (g.winner === 'Spies'), me = pq && s.player.toLowerCase() === pq;
        h += '<td class="slot ' + (sd[t] || '') + (won ? ' won' : '') + (me ? ' me' : '') + '">' + (s.player ? '<b>' + esc(s.player) + '</b>' : '') +
          (s.role ? '<span>' + esc(s.role) + (s.pts !== null ? ' · ' + n1(s.pts) + ' pts' : '') + '</span>' : '') + '</td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table></div>' + (shown ? '' : '<p class="empty">No games match.</p>') + '</section>';
    $('view-games').innerHTML = h;
    $('g-team').addEventListener('change', function (e) { gTeam = +e.target.value; renderGames(); });
    $('g-player').addEventListener('change', function (e) { gPlayer = e.target.value; renderGames(); });
    $('g-show').addEventListener('change', function (e) { gShow = e.target.value; renderGames(); });
  }

  /* ---------- players ---------- */
  var pTeam = -1, pQ = '', pSort = 'team';
  function alpha(a, b) { return a.player.toLowerCase().localeCompare(b.player.toLowerCase()); }
  /* Sorts with the sheet's tiebreaks: a perfect record over more games ranks higher, then more points, then the alphabet. */
  var SORTS = {
    team: ['Team', null],
    score: ['Score', function (a, b) { return (b.score - a.score) || (b.wr - a.wr) || (b.gp - a.gp) || alpha(a, b); }],
    wr: ['Win rate', function (a, b) { return (b.wr - a.wr) || (b.gp - a.gp) || (b.score - a.score) || alpha(a, b); }],
    w: ['Wins', function (a, b) { return (b.w - a.w) || (b.wr - a.wr) || (b.score - a.score) || alpha(a, b); }],
    gp: ['Games', function (a, b) { return (b.gp - a.gp) || (b.score - a.score) || (b.wr - a.wr) || alpha(a, b); }],
    pick: ['Draft pick', function (a, b) { return (pkv(a) - pkv(b)) || alpha(a, b); }],
    dh: ['Dark horse', function (a, b) { return (dhv(b) - dhv(a)) || alpha(a, b); }],
    player: ['Name', alpha]
  };
  /* Overall draft pick: snake order from the drafter sheet, 6 picks a round; captains were not picked. */
  var PICK = null, RANK = {}, ROLE = {}, TIED = {};
  function pickMap() {
    if (PICK) return PICK;
    PICK = {};
    DRAFT.board.forEach(function (row) {
      if (row.r === 'C') return;
      row.picks.forEach(function (pl, i) { PICK[lc(pl)] = (row.r - 1) * 6 + (row.dir === '<--' ? 6 - i : i + 1); });
    });
    return PICK;
  }
  function pkv(p) { var v = pickMap()[lc(p.player)]; return v === undefined ? 1e9 : v; }
  /* Dark horse: draft pick minus place on the score standings, so a late pick ranked high scores well. */
  function dhv(p) { var v = pickMap()[lc(p.player)], r = RANK[lc(p.player)]; return v === undefined || !r ? -1e9 : v - r; }
  function playerMeta() {
    RANK = {}; ROLE = {};
    /* A true tie (same score and same games) shares its rank. */
    TIED = {}; var prev = null, rk = 0;
    T.players.slice().sort(SORTS.score[1]).forEach(function (p, i) {
      if (!(prev && prev.score === p.score && prev.gp === p.gp)) rk = i + 1; else { TIED[lc(prev.player)] = 1; TIED[lc(p.player)] = 1; }
      RANK[lc(p.player)] = rk; prev = p;
    });
    T.teams.forEach(function (tm) { tm.roster.forEach(function (r, k) { if (k < 2) ROLE[lc(r.player)] = k === 0 ? 'C' : 'VC'; }); });
  }
  function nameTag(name) { var r = ROLE[lc(name)] || (SUBS_BY[lc(name)] ? 'sub' : ''); return esc(name) + (r ? ' <span class="sub2">(' + r + ')</span>' : ''); }
  function renderPlayers() {
    playerMeta();
    var list = T.players.filter(function (p) { return (pTeam < 0 || teamIdx(p.team) === pTeam) && (!pQ || p.player.toLowerCase().indexOf(pQ) >= 0); });
    if (pSort === 'team') {
      /* Team 1 to 6 in draft order (the captains' order on the drafter sheet), then each roster as the order switch says. */
      var tOrd = {}, pos = {};
      DRAFT.board[0].picks.forEach(function (c, i) { T.teams.forEach(function (tm, t) { if (tm.roster[0] && lc(tm.roster[0].player) === lc(c)) tOrd[t] = i; }); });
      T.teams.forEach(function (tm) { rosterOrder(tm.roster).forEach(function (r, i) { pos[lc(r.player)] = i; }); });
      var tk = function (p) { var t = teamIdx(p.team); return tOrd[t] === undefined ? 9 + t : tOrd[t]; };
      var pk = function (p) { var v = pos[lc(p.player)]; return v === undefined ? 99 : v; };
      list.sort(function (a, b) { return (tk(a) - tk(b)) || (pk(a) - pk(b)) || alpha(a, b); });
    } else list.sort(SORTS[pSort][1]);
    var h = '<section class="panel"><h2>Players</h2><p class="sub">Personal scores, as the sheet counts them. Players on the same score and the same games are tied and share a rank, shown with =; otherwise the order follows the sheet: a better win rate, then more games. Dark horse is draft pick minus rank on that score order, so a late pick ranked high scores well. Captains weren\'t picked, so they show -, as do players added after the draft.</p>' +
      '<div class="filters"><label class="sr" for="p-q">Find a player</label><input class="in" id="p-q" type="search" placeholder="Find a player" value="' + esc(pQ) + '">' +
      '<label class="sr" for="p-team">Team</label><select class="in" id="p-team"><option value="-1">All teams</option>' +
      T.teams.map(function (tm, t) { return '<option value="' + t + '"' + (pTeam === t ? ' selected' : '') + '>' + esc(tm.name) + '</option>'; }).join('') + '</select>' +
      '<span class="cmp-l" id="p-sort-l">Sort by</span><div class="seg" role="group" aria-labelledby="p-sort-l" id="p-sort">' +
      Object.keys(SORTS).map(function (k) { return '<button type="button" data-k="' + k + '" aria-pressed="' + (pSort === k) + '">' + SORTS[k][0] + '</button>'; }).join('') + '</div></div>' +
      (pSort === 'team' ? orderSeg('p-ro', 'Order players within team') : '') +
      '<div class="scroll"><table class="dt"><thead><tr><th>#</th><th>Player</th><th>Team</th><th class="r">Games</th><th class="r">Wins</th><th class="r">Win rate</th><th class="r">Score</th>' + (pSort === 'dh' ? '<th class="r">Rank</th>' : '') + '<th class="r">Draft pick</th><th class="r">Dark horse</th><th class="r">Deductions</th><th>Reason</th></tr></thead><tbody>';
    list.forEach(function (p, k) {
      var t = teamIdx(p.team);
      var rk = pSort === 'score' ? (TIED[lc(p.player)] ? '=' : '') + RANK[lc(p.player)] : (k + 1);
      h += '<tr' + trTeam(t) + '><td class="sub2">' + rk + '</td><td><b>' + nameTag(p.player) + '</b></td><td class="tname">' + chip(t) + esc(p.team) + '</td><td class="r">' + n1(p.gp) + '</td><td class="r">' + n1(p.w) + '</td><td class="r">' + (p.gp ? pct(p.wr) : '–') + '</td><td class="r"><b>' + n1(p.score) + '</b></td>' +
        (pSort === 'dh' ? '<td class="r">' + (TIED[lc(p.player)] ? '=' : '') + (RANK[lc(p.player)] || '') + '</td>' : '') + '<td class="r">' + (pkv(p) < 1e9 ? pkv(p) : '-') + '</td><td class="r">' + (function (d) { return d === -1e9 ? '-' : '<span class="' + (d > 0 ? 'dhu' : d < 0 ? 'dhd' : 'sub2') + '">' + (d > 0 ? '+' : '') + d + '</span>'; })(dhv(p)) + '</td>' +
        '<td class="r nw">' + [p.dp ? ded(p.dp) + ' <span class="sub2">personal</span>' : '', p.dt ? ded(p.dt) + ' <span class="sub2">team</span>' : ''].filter(Boolean).join(', ') + '</td><td class="sub2 nw">' + esc(p.why) + '</td></tr>';
    });
    h += '</tbody></table></div>' + (list.length ? '' : '<p class="empty">No players match.</p>') + '</section>';
    $('view-players').innerHTML = h;
    $('p-q').addEventListener('input', function (e) { pQ = e.target.value.trim().toLowerCase(); renderPlayers(); var nq = $('p-q'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); });
    $('p-team').addEventListener('change', function (e) { pTeam = +e.target.value; renderPlayers(); });
    Array.prototype.forEach.call($('p-sort').querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () { pSort = b.getAttribute('data-k'); renderPlayers(); });
    });
    if (pSort === 'team') bindOrderSeg('p-ro', renderPlayers);
  }

  /* A table that shows about n rows and scrolls, with its header and pinned rows held at the top. */
  function scrollPins(wrap, n) {
    if (!wrap) return;
    var tb = wrap.querySelector('table'), hh = tb.tHead ? tb.tHead.offsetHeight : 0;
    if (!hh) return; /* not on screen yet: measured when the tab is shown */
    var rows = tb.tBodies[0].rows, y = hh - 1, h = hh, i;
    for (i = 0; i < rows.length; i++) {
      if (/\bpin\b/.test(rows[i].className)) {
        Array.prototype.forEach.call(rows[i].cells, function (c) { c.classList.add('stk'); c.style.top = y + 'px'; });
        y += rows[i].offsetHeight;
      }
      if (i < n) h += rows[i].offsetHeight;
    }
    if (rows.length > n) { wrap.style.maxHeight = (h + 2) + 'px'; wrap.style.overflowY = 'auto'; }
  }
  /* ---------- fantasy: the sheet's wide layout, ticked teams pinned on top ---------- */
  var fPins = null;
  try { fPins = JSON.parse(localStorage.getItem('avalon-fz-pins') || 'null'); } catch (e) { fPins = null; }
  function renderFantasy() {
    var list = T.fantasy.filter(function (f) { return f.team; });
    var opt = list.filter(function (f) { return f.rank === '-' || /optimal/i.test(f.team); })[0];
    var rest = list.filter(function (f) { return f !== opt; });
    function key(f) { return f.drafter + '|' + f.team; }
    /* Optimal Fantasy and first place start ticked. */
    var pins = fPins || [opt ? key(opt) : '', rest[0] ? key(rest[0]) : ''];
    var on = {}; pins.forEach(function (k) { on[k] = 1; });
    var top = list.filter(function (f) { return on[key(f)]; }), below = list.filter(function (f) { return !on[key(f)]; });
    var rounds = 0; list.forEach(function (f) { rounds = Math.max(rounds, f.picks.length); });
    var h = '<section class="panel fz"><h2>Fantasy league</h2><p class="sub">Each drafter\'s captain and picks, with each pick\'s games played (G) and points. Tick a team to pin it to the top for comparison. Optimal Fantasy, the best possible draft, and first place start pinned.</p>' +
      '<div class="scroll fzwrap"><table class="dt fzt"><thead><tr><th class="fp"><span class="sr">Pin</span></th><th class="f0">Rank</th><th class="f1"><div class="rsz" title="Drag the corner to widen">Team</div></th><th class="r">G</th><th class="r">Pts</th><th class="r">PPG</th>';
    for (var r = 0; r < rounds; r++) h += '<th colspan="3" class="rd">' + (r === 0 ? 'Captain' : 'Round ' + r) + '</th>';
    h += '</tr></thead><tbody>';
    function row(f, cls) {
      var k = key(f);
      var o = '<tr class="' + cls + (f === opt ? ' opt' : '') + '"><td class="fp"><input type="checkbox" class="fz-pin" data-k="' + esc(k) + '"' + (on[k] ? ' checked' : '') + ' aria-label="Pin ' + esc(f.team) + ' to the top"></td><td class="f0">' + esc(f.rank) + '</td><td class="f1"><b class="clamp2" title="' + esc(f.team) + '">' + esc(f.team) + '</b>' + (f.drafter && f.drafter !== '-' ? '<div class="sub2">' + esc(f.drafter) + '</div>' : '') + '</td>' +
        '<td class="r">' + n1(f.games) + '</td><td class="r"><b>' + n1(f.pts) + '</b></td><td class="r">' + (f.ppg !== null ? (Math.round(f.ppg * 100) / 100).toFixed(2) : '') + '</td>';
      for (var r = 0; r < rounds; r++) {
        var p = f.picks[r], same = opt && f !== opt && p && opt.picks[r] && opt.picks[r].player.toLowerCase() === p.player.toLowerCase();
        o += p ? '<td class="pk rd' + (same ? ' same' : '') + '">' + esc(p.player) + '</td><td class="r sub2">' + n1(Math.round(p.g * 100) / 100) + '</td><td class="r">' + n1(p.pts) + '</td>' : '<td class="rd"></td><td></td><td></td>';
      }
      return o + '</tr>';
    }
    top.forEach(function (f, i) { h += row(f, 'pin' + (i === top.length - 1 ? ' pinlast' : '')); });
    below.forEach(function (f) { h += row(f, ''); });
    h += '</tbody></table></div><p class="footnote">Underlined picks match the optimal draft for that round.</p></section>';
    var w0 = $('view-fantasy').querySelector('.fzwrap'), sx = w0 ? w0.scrollLeft : 0;
    $('view-fantasy').innerHTML = h;
    var sy = w0 ? w0.scrollTop : 0, w1 = $('view-fantasy').querySelector('.fzwrap'); if (w1) { scrollPins(w1, 15); w1.scrollLeft = sx; w1.scrollTop = sy; }
    Array.prototype.forEach.call(document.querySelectorAll('.fz-pin'), function (cb) {
      cb.addEventListener('change', function () {
        var k = cb.getAttribute('data-k'), next = pins.filter(function (x) { return x && x !== k; });
        if (cb.checked) next.push(k);
        fPins = next;
        try { localStorage.setItem('avalon-fz-pins', JSON.stringify(fPins)); } catch (e) {}
        renderFantasy();
      });
    });
  }

  /* ---------- fantasy and MVP odds ---------- */
  /* From the official drafter sheet: each player's draft round (0 is captain) and the games they asked for at signup. Bold in its final teams are each team's first two: captain and vice-captain. */
  var DRAFT = {"round":{"devers":0,"killer":0,"Queen00":0,"Iconic":0,"Destroyerofworlds":0,"Mick78910":0,"imbapingu":1,"Maximovic96":1,"wanglebangle":1,"FeelsRiddle":1,"Ref-Rain":1,"RadiantCowbells":1,"sidewalkill":2,"AveHunter":2,"420LlamaPerci":2,"Armthur":2,"Crouton":2,"jsm":2,"Zee123":3,"orgasmicoolong":3,"pat":3,"muteevader18":3,"Gawaine":3,"Autoprick":3,"Stromblessed":4,"Spellblade":4,"retributionist":4,"hermione":4,"wolfbloodwitch":4,"BasicNerd":4,"nyed":5,"kbizzle":5,"benjamin172":5,"hannah8":5,"ProNub":5,"shxxx":5,"OhBabyATripleOhhhhYeahhhh":6,"gimbap":6,"SquirlinMerlin":6,"NoLifeKing":6,"AlanWilder":6,"SadNixon":6,"ObeyMrWalrus":7,"Wednesday":7,"GioIzHawt":7,"TheBlueDude7":7,"Ragdoll0100":7,"Glorious":7,"kingsman":8,"Jaro":8,"Wrath":8,"Severus":8,"Nightsnake":8,"Sachin151":8,"SaxJon":9,"Sakl":9,"KingGus":9,"MuscatGrapes":9,"SecretJeb":9,"HONGA":9,"MistyTheNail":10,"perryy":10,"carpetcat":10,"Thiercy":10,"montyjava":10,"Abe":10,"Devil74488":11,"TrueParanormal":11,"Steamkeygiveaway":11,"Shaw":11,"TheHats":11,"ShoeFly":11},"desired":{"wolfbloodwitch":4,"ohbabyatripleohhhhyeahhhh":3,"obeymrwalrus":4.5,"feelsriddle":3.14,"perryy":4,"sadnixon":4,"wanglebangle":5,"saxjon":6,"retributionist":3,"420llamaperci":5,"jaro":2,"alanwilder":3,"hannah8":3,"spellblade":4,"kbizzle":5,"imbapingu":5,"kingsman":4,"gimbap":3,"ragdoll0100":3,"crouton":6,"sidewalkill":4.5,"wednesday":3,"zee123":6,"basicnerd":6,"autoprick":5,"hermione":6,"radiantcowbells":6,"squirlinmerlin":6,"stromblessed":5,"nightsnake":6,"sakl":3,"severus":6,"steamkeygiveaway":4,"sachin151":3,"secretjeb":2,"thehats":6,"abe":6,"wrath":3,"shxxx":3,"nyed":6,"pronub":2,"orgasmicoolong":2,"avehunter":6,"jsm":6,"pat":5,"honga":4,"ref-rain":6,"armthur":6,"muscatgrapes":5,"muteevader18":4,"devil74488":3,"benjamin172":5,"maximovic96":6,"carpetcat":3,"thiercy":4,"gawaine":6,"mistythenail":3,"glorious":2,"shoefly":2,"trueparanormal":3,"nolifeking":2,"thebluedude7":3,"shaw":6,"montyjava":2,"gioizhawt":5,"kinggus":2},"board":[{"r":"C","dir":"","picks":["devers","killer","Queen00","Iconic","Destroyerofworlds","Mick78910"]},{"r":1,"dir":"-->","picks":["imbapingu","Maximovic96","wanglebangle","FeelsRiddle","Ref-Rain","RadiantCowbells"]},{"r":2,"dir":"<--","picks":["sidewalkill","AveHunter","420LlamaPerci","Armthur","Crouton","jsm"]},{"r":3,"dir":"-->","picks":["Zee123","orgasmicoolong","pat","muteevader18","Gawaine","Autoprick"]},{"r":4,"dir":"<--","picks":["Stromblessed","Spellblade","retributionist","hermione","wolfbloodwitch","BasicNerd"]},{"r":5,"dir":"-->","picks":["nyed","kbizzle","benjamin172","hannah8","ProNub","shxxx"]},{"r":6,"dir":"<--","picks":["OhBabyATripleOhhhhYeahhhh","gimbap","SquirlinMerlin","NoLifeKing","AlanWilder","SadNixon"]},{"r":7,"dir":"-->","picks":["ObeyMrWalrus","Wednesday","GioIzHawt","TheBlueDude7","Ragdoll0100","Glorious"]},{"r":8,"dir":"<--","picks":["kingsman","Jaro","Wrath","Severus","Nightsnake","Sachin151"]},{"r":9,"dir":"-->","picks":["SaxJon","Sakl","KingGus","MuscatGrapes","SecretJeb","HONGA"]},{"r":10,"dir":"<--","picks":["MistyTheNail","perryy","carpetcat","Thiercy","montyjava","Abe"]},{"r":11,"dir":"RNG","picks":["Devil74488","TrueParanormal","Steamkeygiveaway","Shaw","TheHats","ShoeFly"]}],"trades":["Jaro <-> SaxJon","Crouton <-> sidewalkill"]};
  var GKEY = 'avalon-games-v1', FO_N = 10000, FO_SD = 0.5, FO_CAP = 2.5, FO_HOT = 0.03, FO_PILOT = 5000;
  var BTAB = { 'B': [0, 1, 3, 5], 'B+': [0, 2, 4, 7] };
  var foOver = {};
  /* Players replaced during the event: their results stay, their name is struck out, and they play no more games. */
  var GONE = { thehats: 'AkaneSusQueen', severus: '' };
  /* Captains assumed to hand their 6th game to another player. */
  var GIVES = { killer: 'maximovic96', mick78910: 'jsm', devers: 'sidewalkill' };
  var GIVEN = {}; for (var gk in GIVES) GIVEN[GIVES[gk]] = gk; GIVEN['imbapingu'] = 'fixed'; /* hard-coded: imbapingu plays 6 games */
  try { foOver = JSON.parse(localStorage.getItem(GKEY) || '{}') || {}; } catch (e) { foOver = {}; }
  /* how many simulations: 10,000 (default), 100,000 or 1,000,000, kept in this browser */
  var FO_NS = [[10000, '10k', 1, '~1 sec'], [100000, '100k', 0.3, '~6 sec'], [1000000, '1M', 0.1, '~1 min']];
  try { var fon0 = +localStorage.getItem('avalon-fo-n'); if (FO_NS.some(function (x) { return x[0] === fon0; })) FO_N = fon0; } catch (e) {}
  function foNoise() { var r = FO_NS.filter(function (x) { return x[0] === FO_N; })[0]; return r ? r[2] : 1; }
  var foRes = null, foKey = '', foJob = 0;
  function lc(s) { return String(s || '').trim().toLowerCase(); }
  function dget(map, name) { var k = lc(name); for (var x in map) if (lc(x) === k) return map[x]; return undefined; }
  /* Roster order: the sheet's (captain, vice-captain, then A to Z) or draft order, with anyone added later at the end. */
  var rOrder = 'alpha';
  try { if (localStorage.getItem('avalon-ro') === 'draft') rOrder = 'draft'; } catch (e) {}
  function rosterOrder(list, nameOf) {
    nameOf = nameOf || function (r) { return r.player; };
    if (rOrder !== 'draft') return list;
    return list.map(function (r, i) { var d = dget(DRAFT.round, nameOf(r)); return [d === undefined ? 99 : d, i, r]; })
      .sort(function (a, b) { return (a[0] - b[0]) || (a[1] - b[1]); }).map(function (x) { return x[2]; });
  }
  function orderSeg(id, label) {
    return '<div class="filters"><span class="cmp-l" id="' + id + '-l">' + (label || 'Order players') + '</span><div class="seg" role="group" aria-labelledby="' + id + '-l" id="' + id + '">' +
      '<button type="button" data-v="alpha" aria-pressed="' + (rOrder === 'alpha') + '">Alphabetical</button><button type="button" data-v="draft" aria-pressed="' + (rOrder === 'draft') + '">Draft order</button></div></div>';
  }
  function bindOrderSeg(id, again) {
    Array.prototype.forEach.call($(id).querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () { rOrder = b.getAttribute('data-v'); try { localStorage.setItem('avalon-ro', rOrder); } catch (e) {} again(); });
    });
  }
  function roleLbl(p) { return p.k === 0 ? '<abbr title="Captain">C</abbr>' : p.k === 1 ? '<abbr title="Vice-captain">VC</abbr>' : p.r === null ? 'Sub' : '<abbr title="Round ' + p.r + '">R' + p.r + '</abbr>'; }

  /* The games still to play, one entry per game number: a bullet game's three parts go to one player. */
  function gamesLeft() {
    var by = {}, list = [];
    T.games.forEach(function (g) {
      if (played(g)) { by[g.n] = 'done'; return; }
      if (by[g.n] === 'done') return;
      if (!by[g.n]) {
        var tp = null; T.types.forEach(function (x) { if (x.code === g.type) tp = x; });
        var u = { n: g.n, type: g.type, at: g.at, tab: BTAB[g.type] || null, pts: tp ? tp.pts : 3 };
        u.value = u.tab ? u.tab[3] : u.pts;
        by[g.n] = u; list.push(u);
      }
    });
    return list.filter(function (u) { return by[u.n] !== 'done'; });
  }

  /* Each team's players with games played so far, and the default guess of their final total. */
  function foModel() {
    var left = gamesLeft(), stat = {};
    T.players.forEach(function (p) { stat[lc(p.player)] = p; });
    var teams = T.teams.map(function (tm, t) {
      var ps = tm.roster.map(function (r, k) {
        var r0 = dget(DRAFT.round, r.player), des = dget(DRAFT.desired, r.player), st = stat[lc(r.player)] || {};
        var sub = r0 === undefined;
        var cap = k === 0 && GIVES[lc(r.player)] ? 5 : k < 2 || GIVEN[lc(r.player)] ? 6 : 5;
        return { name: r.player, t: t, k: k, r: sub ? null : r0, des: des, sub: sub, gp: r.gp || 0, cap: cap,
          score: st.score || 0, w: st.w || 0, prio: k === 0 ? 0 : k === 1 ? 0.5 : sub ? 13 : r0 };
      });
      return { name: tm.name, ps: ps };
    });
    teams.forEach(function (tm) {
      var slots = left.length;
      tm.ps.forEach(function (p) {
        if (lc(p.name) in GONE) p.sub = true; /* replaced mid-event: keeps the games already played, no more */
        var floor = p.sub ? p.gp : Math.max(2, p.gp); if (GIVEN[lc(p.name)] && !p.sub) floor = Math.max(floor, p.cap); /* a captain's donated 6th game is never taken back when a team is evened out */
        /* captain and VC 6; rounds 2-4 play 5; last two rounds 2; a straight line from 5 down to 2 in between */
        var byRound = p.cap === 6 ? 6 : p.k === 0 ? 5 : p.r <= 4 ? 5 : p.r >= 10 ? 2 : 5 - 3 * (p.r - 4) / 6;
        p.floor = floor;
        p.guess = p.sub ? p.gp : Math.max(floor, Math.min(p.cap, byRound));
        p.def = Math.max(floor, Math.min(p.cap, Math.round(p.guess)));
      });
      /* Make the team's totals fill exactly the games left: add to the earliest picks with room, take from the latest. */
      var need = slots - tm.ps.reduce(function (s, p) { return s + p.def - p.gp; }, 0), guard = 0;
      var order = tm.ps.slice().sort(function (a, b) { return (a.prio - b.prio) || ((b.guess - b.def) - (a.guess - a.def)); });
      while (need !== 0 && guard++ < 400) {
        var moved = false, i;
        if (need > 0) { for (i = 0; i < order.length && need > 0; i++) if (!order[i].sub && order[i].def < order[i].cap) { order[i].def++; need--; moved = true; } }
        else { for (i = order.length - 1; i >= 0 && need < 0; i--) if (order[i].def > order[i].floor) { order[i].def--; need++; moved = true; } }
        if (!moved) break;
      }
      tm.ps.forEach(function (p) { var o = foOver[lc(p.name)]; p.tot = typeof o === 'number' ? o : p.def; });
    });
    return { left: left, teams: teams };
  }

  /* Rules: at least 2 games each, at most 5, 6 for captain and vice-captain; a captain on 5 may hand the 6th to one other player. */
  function foCheck(m) {
    return m.teams.map(function (tm) {
      var probs = [], fill = tm.ps.reduce(function (s, p) { return s + p.tot - p.gp; }, 0);
      if (fill !== m.left.length) probs.push((fill > m.left.length ? 'Over' : 'Under') + ' by ' + Math.abs(fill - m.left.length) + ' game' + (Math.abs(fill - m.left.length) === 1 ? '' : 's'));
      var six = tm.ps.filter(function (p) { return p.k >= 2 && p.tot >= 6; });
      tm.ps.forEach(function (p) {
        if (p.tot < p.gp) probs.push(p.name + ' has already played ' + p.gp);
        else if (!p.sub && p.tot < 2) probs.push(p.name + ' must play at least 2');
        if (p.tot > 6 || (p.k >= 2 && p.tot > 5 && six.length > 1)) probs.push(p.name + ' is over the limit');
      });
      if (six.length === 1 && tm.ps[0].tot > 5) probs.push(six[0].name + ' can only have 6 if the captain gives up their 6th');
      return probs;
    });
  }

  function foRun(m, done, lbl) {
    var job = ++foJob, s = 1234567;
    function rnd() { s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    function gauss() { var u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    var P = [], idx = {};
    m.teams.forEach(function (tm) { tm.ps.forEach(function (p) { idx[lc(p.name)] = P.length; P.push(p); }); });
    var NP = P.length, G = m.left.length;
    var tokens = m.teams.map(function (tm) { var a = []; tm.ps.forEach(function (p) { for (var i = p.gp; i < p.tot; i++) a.push(idx[lc(p.name)]); }); return a; });
    var sixes = []; m.left.forEach(function (u, i) { if (u.type === 'S+') sixes.push(i); });
    var FZ = T.fantasy.filter(function (f) { return !(f.rank === '-' || /optimal/i.test(f.team)); });
    /* Gio's team (few games left in its picks) can be left out: a second set of places is kept without it. */
    var EXI = -1; FZ.forEach(function (f, i) { if (lc(f.drafter) === 'gioizhawt') EXI = i; });
    var f1x = new Float64Array(FZ.length), f3x = new Float64Array(FZ.length), fLx = new Float64Array(FZ.length);
    var fp = FZ.map(function (f) { return f.picks.map(function (p) { var i = idx[lc(p.player)]; return i === undefined ? -1 : i; }); });
    var addP = new Float64Array(NP), addW = new Float64Array(NP), addG = new Float64Array(NP);
    var mvp1 = new Float64Array(NP), mvp3 = new Float64Array(NP), sumP = new Float64Array(NP), gLeft = new Float64Array(NP);
    var f1 = new Float64Array(FZ.length), f3 = new Float64Array(FZ.length), fL = new Float64Array(FZ.length), fSum = new Float64Array(FZ.length);
    var who = new Int32Array(6 * G), tot = new Float64Array(FZ.length), fin = new Float64Array(NP);
    var runs = 0, KN = 0;
    /* players in the MVP running (FO_HOT+ to win it in a first pass) always take their team's biggest games */
    var hot = new Uint8Array(NP), piloting = true;
    tokens.forEach(function (a) { KN = Math.max(KN, a.length); });
    var kv = new Float64Array(Math.max(KN, G)), ki = new Int32Array(Math.max(KN, G)), gv = new Float64Array(G), gi = new Int32Array(G);
    function isort(v, ix, n) { for (var i = 1; i < n; i++) { var x = v[i], y = ix[i], j = i - 1; while (j >= 0 && v[j] > x) { v[j + 1] = v[j]; ix[j + 1] = ix[j]; j--; } v[j + 1] = x; ix[j + 1] = y; } }
    var gpN = new Float64Array(NP), wrN = new Float64Array(NP);
    function better(p1, p2) { return fin[p1] !== fin[p2] ? fin[p1] > fin[p2] : wrN[p1] !== wrN[p2] ? wrN[p1] > wrN[p2] : gpN[p1] > gpN[p2]; }
    function one() {
      addP.fill(0); addW.fill(0); addG.fill(0);
      /* who plays which game: earlier picks lean to the games worth more */
      for (var t = 0; t < 6; t++) {
        var tk = tokens[t], nk = tk.length;
        for (var a1 = 0; a1 < nk; a1++) { var pr0 = P[tk[a1]].k === 0 ? FO_CAP : P[tk[a1]].prio; kv[a1] = hot[tk[a1]] ? pr0 - 100 : pr0 + FO_SD * gauss(); /* captains count like a round 2-3 pick for who plays the bigger games */ ki[a1] = tk[a1]; }
        isort(kv, ki, nk, 1);
        for (var g1 = 0; g1 < G; g1++) { gv[g1] = -(m.left[g1].value + rnd() * 0.5); gi[g1] = g1; }
        isort(gv, gi, G, 1);
        for (var j = 0; j < G; j++) who[t * G + gi[j]] = j < nk ? ki[j] : -1;
        /* nobody plays both of the last two 6-point games */
        if (sixes.length === 2 && who[t * G + sixes[0]] >= 0 && who[t * G + sixes[0]] === who[t * G + sixes[1]]) {
          for (var g2 = 0; g2 < G; g2++) {
            if (g2 === sixes[0] || g2 === sixes[1]) continue;
            var o = who[t * G + g2];
            if (o !== who[t * G + sixes[1]]) { who[t * G + g2] = who[t * G + sixes[1]]; who[t * G + sixes[1]] = o; break; }
          }
        }
      }
      /* results: two spy teams at random, spies win 57.8% of the time (all-time rate); a bullet game is three parts */
      for (var g = 0; g < G; g++) {
        var u = m.left[g], parts = u.tab ? 3 : 1, cnt = [0, 0, 0, 0, 0, 0];
        for (var q = 0; q < parts; q++) {
          var a = Math.floor(rnd() * 6), b = Math.floor(rnd() * 5); if (b >= a) b++;
          var spyWin = rnd() < 0.578;
          for (var t2 = 0; t2 < 6; t2++) if ((t2 === a || t2 === b) === spyWin) cnt[t2]++;
        }
        for (var t3 = 0; t3 < 6; t3++) {
          var pi = who[t3 * G + g]; if (pi < 0) continue;
          addG[pi] += 1;
          if (u.tab) { addP[pi] += u.tab[cnt[t3]]; addW[pi] += cnt[t3] / 3; }
          else if (cnt[t3]) { addP[pi] += u.pts; addW[pi] += 1; }
        }
      }
      /* MVP: most points, then win rate, then games */
      var b1 = -1, b2 = -1, b3 = -1;
      for (var x = 0; x < NP; x++) {
        fin[x] = P[x].score + addP[x]; sumP[x] += fin[x]; gLeft[x] += addG[x];
        gpN[x] = P[x].gp + addG[x]; wrN[x] = gpN[x] ? (P[x].w + addW[x]) / gpN[x] : 0;
        if (b1 < 0 || better(x, b1)) { b3 = b2; b2 = b1; b1 = x; }
        else if (b2 < 0 || better(x, b2)) { b3 = b2; b2 = x; }
        else if (b3 < 0 || better(x, b3)) b3 = x;
      }
      mvp1[b1] += 1; mvp3[b1] += 1; if (b2 >= 0) mvp3[b2] += 1; if (b3 >= 0) mvp3[b3] += 1;
      /* fantasy: the sum of each drafter's picks; a tie for a place is shared */
      for (var f = 0; f < FZ.length; f++) {
        var sum = FZ[f].pts || 0, pk = fp[f];
        for (var k = 0; k < pk.length; k++) if (pk[k] >= 0) sum += addP[pk[k]];
        tot[f] = sum; fSum[f] += sum;
      }
      var v1 = -1e9, v2 = -1e9, v3 = -1e9, nTop = 0, vL = 1e9, nL = 0;
      for (var f2 = 0; f2 < FZ.length; f2++) {
        var tv = tot[f2];
        if (tv < vL) vL = tv;
        if (tv > v1) { v3 = v2; v2 = v1; v1 = tv; } else if (tv > v2) { v3 = v2; v2 = tv; } else if (tv > v3) v3 = tv;
      }
      for (var f4 = 0; f4 < FZ.length; f4++) { if (tot[f4] === v1) nTop++; if (tot[f4] === vL) nL++; }
      for (var f7 = 0; f7 < FZ.length; f7++) if (tot[f7] === vL) fL[f7] += 1 / nL;
      for (var f6 = 0; f6 < FZ.length; f6++) { if (tot[f6] === v1) f1[f6] += 1 / nTop; if (tot[f6] >= v3) f3[f6] += 1; }
      if (EXI >= 0) {
        var w1 = -1e9, w2 = -1e9, w3 = -1e9, mT = 0, wL = 1e9, mL = 0, e;
        for (e = 0; e < FZ.length; e++) {
          if (e === EXI) continue;
          var ev = tot[e];
          if (ev < wL) wL = ev;
          if (ev > w1) { w3 = w2; w2 = w1; w1 = ev; } else if (ev > w2) { w3 = w2; w2 = ev; } else if (ev > w3) w3 = ev;
        }
        for (e = 0; e < FZ.length; e++) { if (e !== EXI) { if (tot[e] === w1) mT++; if (tot[e] === wL) mL++; } }
        for (e = 0; e < FZ.length; e++) { if (e === EXI) continue; if (tot[e] === w1) f1x[e] += 1 / mT; if (tot[e] >= w3) f3x[e] += 1; if (tot[e] === wL) fLx[e] += 1 / mL; }
      }
      runs++;
    }
    function chunk() {
      if (job !== foJob) return;
      if (piloting) {
        while (runs < FO_PILOT) one();
        for (var hh = 0; hh < NP; hh++) hot[hh] = mvp1[hh] / runs >= FO_HOT ? 1 : 0;
        [mvp1, mvp3, sumP, gLeft, f1, f3, fL, fSum, f1x, f3x, fLx].forEach(function (a) { a.fill(0); });
        runs = 0; piloting = false;
      }
      var stop = Math.min(FO_N, runs + 1000);
      while (runs < stop) one();
      if (runs < FO_N) { var b = $('fo-prog'); if (b) b.textContent = (lbl || 'Simulating… ') + Math.round(100 * runs / FO_N) + '%'; setTimeout(chunk, 0); return; }
      done({
        n: runs, P: P, FZ: FZ, ex: EXI, hot: P.filter(function (p, i) { return hot[i]; }).map(function (p) { return p.name; }),
        mvp: P.map(function (p, i) { return { p: p, p1: mvp1[i] / runs, p3: mvp3[i] / runs, avg: sumP[i] / runs, left: gLeft[i] / runs }; }),
        fz: FZ.map(function (f, i) { return { f: f, p1: f1[i] / runs, p3: f3[i] / runs, pL: fL[i] / runs, avg: fSum[i] / runs,
          p1x: f1x[i] / runs, p3x: f3x[i] / runs, pLx: fLx[i] / runs,
          left: fp[i].reduce(function (s2, pi) { return s2 + (pi >= 0 ? P[pi].tot - P[pi].gp : 0); }, 0) }; })
      });
    }
    setTimeout(chunk, 0);
  }

  /* The odds just before the last game: the same simulation with that game's result taken back out (its points, wins and games off each player who played it, and those points off each fantasy team that picked them), so the tables can show the change since. */
  var foPrev = null;
  function foRewind() {
    var last = null;
    T.games.forEach(function (g) { if (played(g) && (!last || (g.at || 0) > (last.at || 0) || ((g.at || 0) === (last.at || 0) && g.n > last.n))) last = g; });
    if (!last) return null;
    var n = last.n, rows = T.games.filter(function (g) { return g.n === n && played(g); }), bul = rows.length > 1 || !!BTAB[last.type];
    var dP = {}, dW = {}, dG = {};
    rows.forEach(function (g) {
      var sd = sides(g);
      g.slots.forEach(function (s, t) {
        if (!s.player) return;
        var k = lc(s.player), won = sd[t] ? (sd[t] === 'spy') === (g.winner === 'Spies') : (s.pts || 0) > 0;
        dP[k] = (dP[k] || 0) + (s.pts || 0); dW[k] = (dW[k] || 0) + (won ? (bul ? 1 / 3 : 1) : 0); dG[k] = 1;
      });
    });
    function cp(o, ch) { var r = {}, x; for (x in o) r[x] = o[x]; for (x in ch) r[x] = ch[x]; return r; }
    return { n: n, T: cp(T, {
      games: T.games.map(function (g) { return g.n === n ? cp(g, { winner: '' }) : g; }),
      players: T.players.map(function (p) { var k = lc(p.player); return dG[k] ? cp(p, { score: (p.score || 0) - (dP[k] || 0), w: (p.w || 0) - (dW[k] || 0), gp: (p.gp || 0) - 1 }) : p; }),
      teams: T.teams.map(function (tm) { return cp(tm, { roster: tm.roster.map(function (r) { return dG[lc(r.player)] ? cp(r, { gp: (r.gp || 0) - 1 }) : r; }) }); }),
      fantasy: T.fantasy.map(function (f) { var d = 0; f.picks.forEach(function (p) { d += dP[lc(p.player)] || 0; }); return d ? cp(f, { pts: (f.pts || 0) - d }) : f; })
    }) };
  }
  function foRunPrev(key) {
    var rw = foRewind(); if (!rw) return;
    var T0 = T;
    T = rw.T;
    try {
      var m2 = foModel();
      if (foCheck(m2).every(function (a) { return !a.length; })) foRun(m2, function (res) {
        if (key !== foKey) return;
        foPrev = { n: rw.n, res: res };
        var pr = $('fo-prog'); if (pr) pr.textContent = '';
        if ((cur === 'fodds' || cur === 'modds') && foRes) foShow(foRes);
      }, 'Working out the change since game ' + rw.n + '… ');
    } finally { T = T0; }
  }
  /* A change in odds, in percentage points; for the chance of finishing last, a rise is bad news. */
  function foDl(now, was, inv) {
    if (was === undefined || was === null || !isFinite(was)) return '';
    var d = (now - was) * 100;
    if (Math.abs(d) < 0.05) return '<span class="dl eq">=0</span>';
    return '<span class="dl ' + ((d > 0) !== !!inv ? 'up' : 'dn') + '">' + (d > 0 ? '▲' : '▼') + Math.abs(d).toFixed(1) + '</span>';
  }
  function foNSeg() {
    return '<div class="filters"><span class="cmp-l" id="fo-n-l">Simulations</span><div class="seg" role="group" aria-labelledby="fo-n-l" id="fo-n">' + FO_NS.map(function (x) { return '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (FO_N === x[0]) + '">' + x[1] + ' <span class="sub2">(±' + x[2] + '%, ' + x[3] + ')</span></button>'; }).join('') + '</div></div><p class="sub2">Each chance is within about ±' + foNoise() + ' percentage point' + (foNoise() === 1 ? '' : 's') + ' of what endless simulations would give (95% of the time). Times are for a desktop; a phone can take a few times longer.</p>';
  }
  function foDlNote() {
    return foPrev ? '<p class="sub2">Under each chance, ▲▼ is the change since game ' + foPrev.n + ': the same simulation run again without game ' + foPrev.n + '\'s result. A change under about ' + foNoise() + ' point' + (foNoise() === 1 ? '' : 's') + ' may just be chance in the simulation; more simulations make that smaller.</p>' : '';
  }
  var foPins = null, foEx = false;
  try { foEx = localStorage.getItem('avalon-fo-ex') === '1'; } catch (e) {}
  try { foPins = JSON.parse(localStorage.getItem('avalon-fo-pins') || 'null'); } catch (e) { foPins = null; }
  function oddsCell(p) { return p >= 0.9995 ? '>99.9%' : p > 0 && p < 0.0005 ? '<0.1%' : (Math.round(p * 1000) / 10).toFixed(1) + '%'; }
  /* Fantasy odds and MVP odds are two tabs sharing one simulation and one set of games per player. */
  var foView = 'fodds';
  function renderMOdds() { foView = 'modds'; renderFOdds(); }
  function renderFOddsTab() { foView = 'fodds'; renderFOdds(); }
  function renderFOdds() {
    var m = foModel(), probs = foCheck(m), ok = probs.every(function (a) { return !a.length; });
    var key = JSON.stringify([FO_N, m.left.map(function (u) { return u.n; }), m.teams.map(function (tm) { return tm.ps.map(function (p) { return [p.name, p.tot, p.gp, p.score]; }); }), T.fantasy.map(function (f) { return f.pts; })]);
    var sims = FO_N.toLocaleString() + ' simulated finishes of the ' + m.left.length + ' games left. The games each player is assumed to play are at the bottom of this tab, and you can change them; the Fantasy odds and MVP odds tabs share them.';
    var h = foView === 'fodds'
      ? '<section class="panel"><h2>Fantasy odds</h2><p class="sub">Chance each fantasy team finishes first, in the top 3 or last, from ' + sims + ' Optimal Fantasy is left out.</p>' + foNSeg() + '<p class="sub2" id="fo-prog" role="status" aria-live="polite"></p><div id="fo-fz"></div></section>'
      : '<section class="panel"><h2>MVP odds</h2><p class="sub">Chance each player finishes with the most personal points, ties going to the better win rate, then more games, from ' + sims + '</p>' + foNSeg() + '<p class="sub2" id="fo-prog" role="status" aria-live="polite"></p><div id="fo-mvp"></div></section>';
    /* assumptions */
    h += '<section class="panel"><h2>Games each player is assumed to play</h2><p class="sub">Totals for the whole tournament, including games already played. C is captain, VC vice-captain, R the draft round. The first guess: captain and vice-captain 6, draft rounds 2 to 4 play 5, the last two rounds play 2, and the rounds between step down from 5 to 2, never below games already played. Then each team is evened out to fill its games. Assumed captain donations of the 6th game: killer to Maximovic96, Mick78910 to jsm and devers to sidewalkill; TheHats and Severus have left and play no more. Each team must fill every game left (' + m.left.length + '). Players need at least 2 games and can have at most 5, or 6 for the captain and vice-captain. A captain on 5 can give the 6th to one other player. In each simulation, earlier picks almost always play the games worth more (captains count as a round 2 to 3 pick here, so the round 1 pick usually gets the biggest games; players in the MVP running, with 3% or more to win it in a first pass, always take their team\'s biggest games first: B+, then S+, then the 5-pointers), and nobody plays both of the last two 6-point games.</p>' +
      '<div class="filters"><button type="button" class="btn" id="fo-reset">Reset to the first guess</button></div>' + orderSeg('fo-ro') + '<div class="fogrid">';
    m.teams.forEach(function (tm, t) {
      var fill = tm.ps.reduce(function (s, p) { return s + p.tot - p.gp; }, 0);
      h += '<div class="foteam"><h3>' + chip(t) + esc(tm.name) + '</h3><table class="dt fot"><thead><tr><th>Player</th><th>Pick</th><th class="r">Played</th><th class="r">Total</th></tr></thead><tbody>';
      rosterOrder(tm.ps, function (p) { return p.name; }).forEach(function (p) {
        h += '<tr><td' + (p.k < 2 ? ' class="b"' : '') + '>' + esc(p.name) + '</td><td class="sub2">' + roleLbl(p) + '</td><td class="r">' + p.gp + '</td><td class="r"><input class="in num fo-in" type="number" inputmode="numeric" min="' + p.gp + '" max="6" step="1" value="' + p.tot + '" data-p="' + esc(lc(p.name)) + '" aria-label="Total games for ' + esc(p.name) + '"' + (foOver[lc(p.name)] !== undefined ? ' data-set="1"' : '') + '></td></tr>';
      });
      h += '</tbody></table><p class="fosum ' + (probs[t].length ? 'bad' : 'good') + '">' + (probs[t].length ? esc(probs[t].join('. ')) + '.' : 'Fills all ' + m.left.length + ' games left.') + ' <span class="sub2">(' + fill + ' assigned)</span></p></div>';
    });
    h += '</div></section>';
    $(foView === 'fodds' ? 'view-modds' : 'view-fodds').innerHTML = '';
    $('view-' + foView).innerHTML = h;
    Array.prototype.forEach.call(document.querySelectorAll('.fo-in'), function (inp) {
      inp.addEventListener('change', function () {
        var v = parseInt(inp.value, 10), k = inp.getAttribute('data-p');
        if (isNaN(v)) delete foOver[k]; else foOver[k] = v;
        try { localStorage.setItem(GKEY, JSON.stringify(foOver)); } catch (e) {}
        renderFOdds();
      });
    });
    bindOrderSeg('fo-ro', renderFOdds);
    Array.prototype.forEach.call($('fo-n').querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () { FO_N = +b.getAttribute('data-v'); try { localStorage.setItem('avalon-fo-n', String(FO_N)); } catch (e) {} renderFOdds(); });
    });
    $('fo-reset').addEventListener('click', function () { foOver = {}; try { localStorage.removeItem(GKEY); } catch (e) {} renderFOdds(); });
    if (!ok) { $('fo-prog').textContent = 'The games below don\'t add up for every team yet, so these odds are from the last set that did.'; if (foRes) foShow(foRes); else $(foView === 'fodds' ? 'fo-fz' : 'fo-mvp').innerHTML = '<p class="empty">Fix the games below to see odds.</p>'; return; }
    if (key === foKey) { if (foRes) foShow(foRes); return; }
    foKey = key; foRes = null; foPrev = null;
    foRun(m, function (res) { foRes = res; var pr = $('fo-prog'); if (pr) pr.textContent = ''; if (cur === 'fodds' || cur === 'modds') foShow(res); foRunPrev(key); });
  }
  function foShow(res) {
    if (!$('fo-fz')) return foShowMvp(res);
    var exOn = foEx && res.ex >= 0;
    var fz = res.fz.map(function (x, i) { return !exOn ? x : i === res.ex ? null : { f: x.f, p1: x.p1x, p3: x.p3x, pL: x.pLx, avg: x.avg, left: x.left }; })
      .filter(Boolean).sort(function (a, b) { return (b.p1 - a.p1) || (b.avg - a.avg); });
    function key(f) { return f.drafter + '|' + f.team; }
    /* The three most likely winners start pinned. */
    var pv = {};
    if (foPrev) foPrev.res.fz.forEach(function (y, i) { pv[key(y.f)] = !exOn ? y : i === foPrev.res.ex ? null : { p1: y.p1x, p3: y.p3x, pL: y.pLx }; });
    function dv(x, k, inv) { var y = pv[key(x.f)]; return y ? foDl(x[k], y[k], inv) : ''; }
    var pins = foPins || fz.slice(0, 3).map(function (x) { return key(x.f); });
    var on = {}; pins.forEach(function (k) { on[k] = 1; });
    var top = [], below = [];
    fz.forEach(function (x, i) { x.i = i; (on[key(x.f)] ? top : below).push(x); });
    var exT = res.ex >= 0 ? res.FZ[res.ex] : null;
    var h = (exT ? '<div class="filters"><span class="cmp-l" id="fo-ex-l">Gio\'s team (' + esc(exT.team) + ')</span><div class="seg" role="group" aria-labelledby="fo-ex-l" id="fo-ex">' +
      '<button type="button" data-v="0" aria-pressed="' + !exOn + '">Include</button><button type="button" data-v="1" aria-pressed="' + exOn + '">Leave out</button></div></div>' +
      '<p class="sub2">' + (exOn ? 'Showing the odds as if ' + esc(exT.team) + ' were not in the league, so the other teams\' chances of finishing first, top 3 and last are among themselves.' :
        esc(exT.team) + ' has only ' + res.fz[res.ex].left + ' games left in its picks, far fewer than the other teams, so it is almost sure to finish last. Choose Leave out to see the odds without it.') + '</p>' : '') +
      '<p class="sub2">Tick a team to pin it to the top. The three most likely winners start pinned.</p>' + foDlNote() +
      '<div class="scroll fozw"><table class="dt fo fzt2"><thead><tr><th class="fp"><span class="sr">Pin</span></th><th>#</th><th>Team</th><th class="r">Points now</th><th class="r">Games left in picks</th><th class="r">Average finish</th><th class="r">Win</th><th class="r">Top 3</th><th class="r">Last</th></tr></thead><tbody>';
    function row(x, cls) {
      var k = key(x.f);
      return '<tr class="' + cls + '"><td class="fp"><input type="checkbox" class="fo-pin" data-k="' + esc(k) + '"' + (on[k] ? ' checked' : '') + ' aria-label="Pin ' + esc(x.f.team) + ' to the top"></td><td class="sub2">' + (x.i + 1) + '</td><td><b>' + esc(x.f.team) + '</b>' + (x.f.drafter && x.f.drafter !== '-' ? ' <span class="sub2">' + esc(x.f.drafter) + '</span>' : '') + '</td><td class="r">' + n1(x.f.pts) + '</td><td class="r">' + x.left + '</td><td class="r">' + (Math.round(x.avg * 10) / 10).toFixed(1) + '</td><td class="r"><b>' + oddsCell(x.p1) + '</b>' + dv(x, 'p1') + '</td><td class="r">' + oddsCell(x.p3) + dv(x, 'p3') + '</td><td class="r">' + oddsCell(x.pL) + dv(x, 'pL', 1) + '</td></tr>';
    }
    top.forEach(function (x, i) { h += row(x, 'pin' + (i === top.length - 1 ? ' pinlast' : '')); });
    below.forEach(function (x) { h += row(x, ''); });
    h += '</tbody></table></div>';
    var w0 = $('fo-fz').querySelector('.fozw'), sy = w0 ? w0.scrollTop : 0;
    $('fo-fz').innerHTML = h;
    var w1 = $('fo-fz').querySelector('.fozw'); scrollPins(w1, 15); w1.scrollTop = sy;
    if (exT) Array.prototype.forEach.call($('fo-ex').querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () { foEx = b.getAttribute('data-v') === '1'; try { localStorage.setItem('avalon-fo-ex', foEx ? '1' : '0'); } catch (e) {} foShow(res); });
    });
    Array.prototype.forEach.call($('fo-fz').querySelectorAll('.fo-pin'), function (cb) {
      cb.addEventListener('change', function () {
        var k = cb.getAttribute('data-k'), next = pins.filter(function (x) { return x && x !== k; });
        if (cb.checked) next.push(k);
        foPins = next;
        try { localStorage.setItem('avalon-fo-pins', JSON.stringify(foPins)); } catch (e) {}
        foShow(res);
      });
    });
  }
  function foShowMvp(res) {
    if (!$('fo-mvp')) return;
    var pv = {}; if (foPrev) foPrev.res.mvp.forEach(function (y) { pv[lc(y.p.name)] = y; });
    function dv(x, k) { var y = pv[lc(x.p.name)]; return y ? foDl(x[k], y[k]) : ''; }
    var mv = res.mvp.slice().sort(function (a, b) { return (b.p1 - a.p1) || (b.avg - a.avg); }), shown = mv.filter(function (x) { return x.p3 > 0; });
    var g = '<div class="scroll"><table class="dt mvp"><thead><tr><th>#</th><th>Player</th><th>Team</th><th class="r">Points now</th><th class="r">Games left</th><th class="r">Average finish</th><th class="r">MVP</th><th class="r">Top 3</th></tr></thead><tbody>';
    shown.forEach(function (x, i) {
      g += '<tr' + trTeam(x.p.t) + '><td class="sub2">' + (i + 1) + '</td><td><b>' + esc(x.p.name) + '</b></td><td class="tname">' + chip(x.p.t) + esc(T.teams[x.p.t].name) + '</td><td class="r">' + n1(x.p.score) + '</td><td class="r">' + (x.p.tot - x.p.gp) + '</td><td class="r">' + (Math.round(x.avg * 10) / 10).toFixed(1) + '</td><td class="r"><b>' + oddsCell(x.p1) + '</b>' + dv(x, 'p1') + '</td><td class="r">' + oddsCell(x.p3) + dv(x, 'p3') + '</td></tr>';
    });
    g = foDlNote() + g;
    g += '</tbody></table></div>' + (res.hot && res.hot.length ? '<p class="sub2">In the MVP running (3% or more to win it in a first pass of ' + FO_PILOT.toLocaleString() + ' runs), so assumed to play their team\'s biggest games: ' + res.hot.map(esc).join(', ') + '.</p>' : '') + (mv.length > shown.length ? '<p class="sub2">The other ' + (mv.length - shown.length) + ' players did not finish in the top 3 in any run, so they are not listed.</p>' : '');
    $('fo-mvp').innerHTML = g;
  }

  /* ---------- draft ---------- */
  function renderDraft() {
    var stat = {}, home = {};
    T.players.forEach(function (p) { stat[lc(p.player)] = p; });
    T.teams.forEach(function (tm, t) { tm.roster.forEach(function (r, k) { home[lc(r.player)] = { t: t, k: k }; }); });
    var first = DRAFT.board[0].picks.map(function (c) { var h0 = home[lc(c)]; return h0 ? h0.t : -1; });
    var h = '<section class="panel"><h2>Draft</h2><p class="sub">The snake draft from the official drafter sheet, with each pick\'s games and personal points so far. Captains and vice-captains are in bold. The last round was picked at random.</p><div class="scroll"><table class="dt draft"><thead><tr><th>Round</th><th></th>';
    first.forEach(function (t, i) { h += '<th>' + (t >= 0 ? chip(t) + esc(T.teams[t].name) : 'Team ' + (i + 1)) + '</th>'; });
    h += '</tr></thead><tbody>';
    DRAFT.board.forEach(function (row) {
      h += '<tr><th scope="row">' + (row.r === 'C' ? 'Captain' : row.r) + '</th><td class="dir sub2">' + (row.dir === '-->' ? '→' : row.dir === '<--' ? '←' : esc(row.dir)) + '</td>';
      row.picks.forEach(function (p, i) {
        var hm = home[lc(p)], st = stat[lc(p)], moved = hm && hm.t !== first[i];
        h += '<td' + (hm && hm.k < 2 ? ' class="b"' : '') + '><span class="pn">' + esc(p) + '</span>' +
          (st ? '<div class="sub2">' + n1(st.gp) + (st.gp === 1 ? ' game · ' : ' games · ') + n1(st.score) + ' pts</div>' : '<div class="sub2">not on a roster</div>') +
          (moved ? '<div class="sub2">traded to ' + chip(hm.t) + esc(T.teams[hm.t].name.replace(/^\S+\s+/, '')) + '</div>' : '') + '</td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    var drafted = {}; DRAFT.board.forEach(function (row) { row.picks.forEach(function (p) { drafted[lc(p)] = 1; }); });
    var added = [], gone = [];
    T.teams.forEach(function (tm, t) { tm.roster.forEach(function (r) { if (!drafted[lc(r.player)]) added.push(chip(t) + esc(r.player)); }); });
    Object.keys(drafted).forEach(function (k) { if (!home[k]) DRAFT.board.forEach(function (row) { row.picks.forEach(function (p) { if (lc(p) === k) gone.push(esc(p)); }); }); });
    h += '<h3>Since the draft</h3><ul class="plain"><li>Trades: ' + DRAFT.trades.map(esc).join('; ') + '</li>' +
      (added.length ? '<li>Joined a roster after the draft: ' + added.join(', ') + '</li>' : '') +
      (gone.length ? '<li>Drafted but no longer on a roster: ' + gone.join(', ') + '</li>' : '') + '</ul></section>';
    $('view-draft').innerHTML = h;
  }

  /* ---------- rules ---------- */
  var RULES = "<p>ProAvalon Tournament #14<\/p>\n<h1>Setup<\/h1>\n<ul>\n<li>Players will be divided into six teams, each headed by one captain and one vice Captain.\n<\/li>\n<li>The tournament format will be 49 six player (6p) games over the week of <b>December 4\u00a0- December 13 <\/b>of the following types:\n<ul>\n<li>Regular Games\n<\/li>\n<li>Special Games\n<\/li>\n<li>Duo Games\n<\/li>\n<li>VC Games\n<\/li>\n<li>Bullet Games\n<\/li>\n<li>Anonymous Games\n<\/li>\n<li>Novice Games\n<\/li>\n<li>Custom Games\n<\/li><\/ul>\n<\/li>\n<li>The roles in play are the Fab Four (Assassin, Merlin, Morgana, Percival) and two Resistance (except for Custom games, which include Melron and Moregano).\n<\/li>\n<li>Games will be private, unranked games with spectator chat muted. To reduce issues with the site and spectator chat, the games will be streamed over Discord.\n<\/li><\/ul>\n<h1>Qualifications<\/h1>\n<ul>\n<li>Players must have at least 25 games played on ProAvalon.\n<ul>\n<li>This ensures that they have played enough games to participate in ranked matches and have completed provisional ranking games.\n<\/li>\n<li>If tournament moderators determine that a player achieved 25 games through artificial means such as spamming bot games or multiaccounting in casual games, that player may be disqualified from joining the tournament.\n<\/li><\/ul>\n<\/li>\n<li>Players must be members of the ProAvalon Discord Server\n<ul>\n<li>All communication regarding game logistics will occur over Discord.\n<\/li><\/ul>\n<\/li>\n<li>Players must sign up with their main account and play with that account through the tournament.\n<ul>\n<li>Using main accounts will help in avoiding tabulation errors.\n<\/li><\/ul>\n<\/li>\n<li>Players must show activity on the site and the Discord server.\n<ul>\n<li>To verify site activity, players are responsible for sending a screenshot of a game they have played to a tournament moderator during the time in between sign ups closing and the time of the draft.\n<\/li><\/ul>\n<\/li>\n<li>Players must sign up for the tournament within the period that the form is open.\n<ul>\n<li>The signup form will be available from <b>November 13 - 27 (closes at 1:00 PM PST).<\/b>\n<\/li>\n<li><b>Captain signups<\/b>\u00a0will be open from <b>November 5 - 13 (closes at 1:00 PM PST)<\/b>.\n<\/li><\/ul>\n<\/li>\n<li>Players must be reliable to behave well in a tournament setting and have not gotten disqualified in the most recent tournament.\n<\/li><\/ul>\n<h1>Captain Responsibilities<\/h1>\n<ul>\n<li>Team Captains are the leaders of the six teams in the tournament. They will be responsible for:\n<ul>\n<li>Drafting their team\n<\/li>\n<li>Selecting a name, emoji, and color for their team\n<ul>\n<li>If a team name references a player, permission from that player must be acquired prior to the name being submitted\n<\/li>\n<li>No two team colors can be very close to each other (this judgement will be made by tournament moderators) nor may two teams pick the same emoji. The first team to submit their pick will be the team to get their desired pick, in cases of conflict.\n<\/li><\/ul>\n<\/li>\n<li>Making sure that there is a player from their team in each tournament game\n<ul>\n<li>Failure to do this will mean the penalties for late joining will be applied to the captain, e.g. if a player has not confirmed their availability for the game, even if they are on the schedule, the captain should ensure a sub is available to join in time\n<\/li><\/ul>\n<\/li>\n<li>Posting the schedule from their teamsheet into their team chat with 20 hours or more notice, pinging the scheduled players\n<\/li>\n<li>Ensuring that their team will follow rules\n<\/li>\n<li>Fostering a positive mental attitude for their team.\n<\/li><\/ul>\n<\/li>\n<li>Captains will be selected through self-nomination and community voting.\n<ul>\n<li>Nomination will take place through the form for player sign up.\n<\/li>\n<li>Captain voting will take place over the dates of <b>November 13 - 27 (closes at 1:00 PM PST).<\/b>\n<ul>\n<li>Players will rank each captain candidate from most preferred to least preferred.\n<\/li>\n<li>Each ranked vote will be tabulated using the method of <a href=\"https://en.wikipedia.org/wiki/Counting_single_transferable_votes\" target=\"_blank\" rel=\"noopener\">Single Transferable Vote<\/a>\u00a0with the Droop Quota and the Gregory method of vote transfer in order to determine the six winners.\n<\/li><\/ul>\n<\/li>\n<li>Three of the captain spots are reserved for those who did not serve as captain in Avalon Tournament #13, while the other three spots are open to any player who meets all necessary\u00a0criteria.\n<\/li><\/ul>\n<\/li>\n<li>Final decisions on captains are subject to tournament moderator approval. All captains must be in good standing on the ProAvalon website and Discord server.\n<\/li>\n<li>Captains will draft teams on <b>November 28 at 1:00 PM PST (date/time subject to captain availability)<\/b>.\n<ul>\n<li>The format of the draft will be a snake draft.\n<ul>\n<li>The captains will pick in an order determined by a Captain\u2019s Game to be played before the draft <b>(date/time subject to captain availability)<\/b>\u00a0between the six captains. The winning captains will, in a random order, get the opportunity to pick their order spot in the draft. The losing players will be assigned to the remaining spots randomly.\n<ul>\n<li>If there is not enough time to perform a Captain\u2019s Game, an order will be randomly generated and captains will pick their order spots in that order.\n<\/li><\/ul>\n<\/li>\n<li>If there are an odd number of rounds, the final round\u2019s picks will be decided randomly.\n<\/li><\/ul>\n<\/li>\n<li>Captains will select whether they would like to communicate across captain chat or a voice call (decided by captains) during the drafting process.\n<\/li>\n<li>Captains must designate a tournament participant to complete their draft in the case that they are not present for the draft as soon as possible after they have been notified they are a captain.\n<ul>\n<li>If the captain is absent, the person will be added to the captain chat temporarily and takes the first spot in the draft for that captain\u2019s team.\n<\/li>\n<li>If no participant is designated, then from the previous community vote, the next person with the highest votes will participate in the draft for the absent captain.\n<\/li><\/ul>\n<\/li>\n<li>Captains will draft from a list of players that have been verified as eligible for the tournament.\n<ul>\n<li>The list will be released with enough time before the draft for captains to make decisions.\n<\/li><\/ul>\n<\/li>\n<li>Captains will be able to trade members for 30 minutes after the draft.\n<\/li><\/ul>\n<\/li>\n<li>Captains should affirm with tournament moderators that they have enough people who can make each game in the schedule.\n<\/li>\n<li>Captains must assure that their team members abide by tournament and site rules.\n<\/li>\n<li>Captains must choose one player to serve as the team Vice Captain.\n<\/li><\/ul>\n<h1>Player Responsibilities<\/h1>\n<ul>\n<li>Players must be in the ProAvalon discord and their teamchat throughout the entire tournament.\n<ul>\n<li>In the event this is not possible for some reason, the player must be willing to keep in regular contact with both their captain and tournament organizers; failure to do this will be considered a ragequit from the tournament.\n<\/li><\/ul>\n<\/li>\n<li>Players must fill out the availability spreadsheet at the start of the tournament for their team\n<\/li>\n<li>If a player is pinged in their teamchat about their schedule for the following day (20 hours+ notice), then they are required to say if they are unavailable unless prior notice has been given they are away during this time\n<\/li>\n<li>Players are responsible for checking their schedule for the following day (20 hours+ notice from a game) to see if they are scheduled\n<\/li>\n<li>A player can be declared \u201cinactive\u201d and eligible for replacement if they have not filled out their availability sheet or otherwise communicated their availability for any games, <b>OR<\/b>\u00a0if they have missed two games that they indicated availability for and were given proper 20-hour-notice for\n<\/li><\/ul>\n<h1>Games and Scoring<\/h1>\n<ul>\n<li>Games fall into eight types (Duo, Special, Regular, VC, Bullet, Anonymous, Novice, Custom).\n<\/li>\n<li>The 49\u00a0games will be split as follows:\n<ul>\n<li>4 Duo (3 Duo, 1 Duo+)\n<\/li>\n<li>5 VC (3 VC, 2 VC+)\n<\/li>\n<li>5 Bullet (4 Bullet, 1 Bullet+)\n<\/li>\n<li>4 Anonymous (3 Anonymous, 1 Anonymous+)\n<\/li>\n<li>2 Novice\n<\/li>\n<li>4 Custom\n<\/li>\n<li>11 Special (9 Special, 2 Special+)\n<\/li>\n<li>14 Regular\n<\/li><\/ul>\n<\/li>\n<li>The scoring is as follows:\n<ul>\n<li>Novice games\n<ul>\n<li>2 points for the winning team\n<\/li><\/ul>\n<\/li>\n<li>Regular and Duo games\n<ul>\n<li>3 points for the winning team\n<\/li><\/ul>\n<\/li>\n<li>VC, Anonymous, Custom, and Duo+ games\n<ul>\n<li>4 points for the winning team.\n<\/li><\/ul>\n<\/li>\n<li>Bullet games\n<ul>\n<li>1/3/5 points for the winning team.\n<\/li><\/ul>\n<\/li>\n<li>Bullet+ games\n<ul>\n<li>2/4/7 points for the winning team.\n<\/li><\/ul>\n<\/li>\n<li>Special, VC+, and Anonymous+ games\n<ul>\n<li>5 points for the winning team.\n<\/li><\/ul>\n<\/li>\n<li>Special+ games\n<ul>\n<li>6 points for the winning team\n<\/li><\/ul>\n<\/li><\/ul>\n<\/li>\n<li>Games will occur under the following logistics:\n<ul>\n<li>Regular Games: A standard 6p with one player from each team\n<ul>\n<li>A 3 minute action/5 minute crit/20 minute assassination in-game timer will be turned on\n<\/li><\/ul>\n<\/li>\n<li>Special Games: A standard 6p with one player from each team that is worth more points.\n<ul>\n<li>A 3 minute action/5 minute crit/20 minute assassination in-game timer will be turned on\n<\/li>\n<li>In Special+ Games, only players who have played a previous 5-point or higher game in the current tournament may play\n<ul>\n<li>In the case of an S+ game occurring before the end of the tournament, that player may play their mandated 5-point game later in the tournament - <b>if they do not, they will incur a 1 point personal and team penalty<\/b>.\n<\/li><\/ul>\n<\/li>\n<li>If a player chooses to play as the player in a Duo or Novice game, they are not allowed to play in a future 5+ point game, and those who have played in 5+ point games are not allowed to play in future Duo or Novice games.\n<\/li>\n<li>The Special+ Games which end the tournament will be played using the Anonymous game rules.\n<\/li><\/ul>\n<\/li>\n<li>Duo Games: A \u201c6p\u201d game with two players from each team.\n<ul>\n<li>A 5 minute action/7 minute crit/20 minute assassination in-game timer will be turned on\n<\/li>\n<li>One of the two players sits in the game and is the main player. The other player will communicate with the player in game over what they might pick or chat.\n<\/li>\n<li>For <b>Duo games, <\/b>there will be a round restriction, where players drafted from <b>the second half of the draft<\/b>\u00a0(round 6 or later) will be eligible to play as the player. This round restriction will depend on sign-ups and communicated to captains before the draft.\n<ul>\n<li>Captains are permitted to play as either role in a Duo game\n<\/li>\n<li>If a player chooses to play as the player in a Duo game, they are not allowed to play in a future 5+ point game, and those who have played in 5+ point games are not allowed to play in future Duo games.\n<\/li><\/ul>\n<\/li>\n<li>If the game reaches assassination, each spy has the first 10 minutes of the normal assassination timer (20 minutes) to discuss with their coaches; during this time, the spies may not communicate with each other. When this 10 minutes is up, the spies may communicate, but can no longer communicate with their coaches.\n<ul>\n<li>If players do not want to use the full 10 minutes of time with their coach, they may say they are ready to assassinate (or similar). If BOTH players say this, their time with their coaches expires and their 10 minutes for communicating with each other begins.\n<\/li>\n<li>During the coach discussion portion of assassination, the resistance players may not communicate in game. When the player portion has begun, the resistance players may \u201cspeechplay\u201d within the confines of the general rules.\n<\/li><\/ul>\n<\/li>\n<li>The two players from each team must communicate in their team VC or the team text channel (decided by team) during their game on the ProAvalon Discord server.\n<ul>\n<li>The two team members must report this choice when confirming that they are ready for the match.\n<\/li>\n<li>If the players choose to use text, the Tournament Organizer(s) responsible for that game must be added to a group DM with the player and coach\n<\/li><\/ul>\n<\/li>\n<li>Coach names will be kept <b>private<\/b>\u00a0until the end of the game. Spies may reveal their coaches publicly during assassination. Players may not discuss the identities of coaches before assassination.\n<\/li>\n<li>No one else may communicate with these two players during the matches. \u00a0Members of their team <b>may<\/b>\u00a0join their Voice Chat but must mute and <b>will not<\/b>\u00a0be provided a password and <b>cannot<\/b>\u00a0unmute in the general vc afterwards or GM.\n<\/li>\n<li>The point of this mode is to encourage healthy coaching and working together with other people in the community. Reports of flaming in voice or text will be taken seriously.\n<\/li>\n<li>The coach will be provided an anonymous account so people cannot guess who is coaching who.\n<\/li><\/ul>\n<\/li>\n<li>VC Games: A standard 6p game with one player from each team that is played in voice chat.\n<ul>\n<li>A 5 minute action/7 minute crit/20 minute assassination in-game timer will be turned on\n<\/li>\n<li>Spectators will be server muted for the duration of play.\n<\/li>\n<li>VC games will not be streamed in VC due to the players in game also being in the VC.\n<\/li>\n<li>Players must be respectful in VC. No yelling, no talking over each other, etc. All site rules apply.\n<\/li><\/ul>\n<\/li>\n<li>Anonymous Games:\n<ul>\n<li>A 3 minute action/5 minute crit/20 minute assassination in-game timer will be turned on\n<\/li>\n<li>Anonymous games will be played on team accounts (Team 1, 2, 3, 4, 5, 6)\n<\/li>\n<li>Players are not allowed to switch during the game \u2013 Must explain the reasons why log out log in happens.\n<\/li>\n<li>Players are not allowed to discuss the true identities of any player in the game, even during assassination.\n<\/li><\/ul>\n<\/li>\n<li>Bullet Games:\n<ul>\n<li>A 30 second action/1.5 minute crit/3 minute assassination in-game timer will be turned on\n<\/li>\n<li>Each Bullet slot on the schedule will play three rounds\n<ul>\n<li>A player must win all three rounds to receive full win and point credit\n<\/li>\n<li>If a player wins only one or two of the three rounds, they will win partial points according to the 1/3/5 or 2/4/7 scale and their team will be credited with \u2153 or \u2154 of a win\n<\/li><\/ul>\n<\/li>\n<li>Spies aren\u2019t allowed to abuse the time on the final mission to discuss their shot.\n<\/li>\n<li>Hammer votes must be made as instantly as possible.\n<ul>\n<li>A warning will be given on the first offense, followed by a 1 point personal score deduction for each additional offense.\n<\/li><\/ul>\n<\/li>\n<li>Blatant stall/abuse will be moderated separately.\n<\/li>\n<li>Playing a Bullet game does not disqualify a player from playing a Duo game or vice versa\n<\/li><\/ul>\n<\/li>\n<li>Novice Games: A standard 6p with one player from each team that is worth less points.\n<ul>\n<li>A 3 minute action/5 minute crit/20 minute assassination in-game timer will be turned on.\n<\/li>\n<li>Newer and less experienced players are encouraged to play in these games, but no hard round limits will be enforced\n<\/li>\n<li>If a player chooses to play in a Novice game, they are not allowed to play in a future 5+ point game, and those who have played in 5+ point games are not allowed to play in future Novice games\n<\/li><\/ul>\n<\/li>\n<li>Custom Games:\n<ul>\n<li>A 3 minute action/5 minute crit/20 minute assassination in-game timer will be turned on.\n<\/li>\n<li>The Melron and Moregano roles will be added\n<\/li><\/ul>\n<\/li><\/ul>\n<\/li><\/ul>\n<h1>Tournament Rules<\/h1>\n<ul>\n<li>The team with the most total points overall, totaled from all of their players and accounting for team score penalties, will win the tournament. If there is a tie, the team with the higher number of total games won will be the winner. If there is a tie in the number of games won, the result will be considered to be a tie.\n<\/li>\n<li>Participants from each team will participate in each game of the tournament.\n<ul>\n<li>Each participant must play a minimum of 2 games\n<ul>\n<li>One must be a non-Duo game\n<\/li>\n<li>One of the two games may be a Duo game\n<\/li><\/ul>\n<\/li><\/ul>\n<\/li>\n<li>Participants from each team will be limited in the maximum number of games they may play.\n<ul>\n<li>The maximum number of single player games will be 5 games.\n<ul>\n<li>Captains and Vice Captains will be allowed to play one additional game, for a total of 6 games.\n<\/li>\n<li>Captains are able to give their additional game to any player in the team (except the Vice Captain) and must inform a tournament organizer if they choose to do so. Vice Captain games cannot be redistributed\n<\/li><\/ul>\n<\/li>\n<li>Participants can coach a maximum of 3 Duo games\n<ul>\n<li>Coaching a Duo game does not count towards a participant\u2019s total number of games played\n<\/li><\/ul>\n<\/li><\/ul>\n<\/li>\n<li>In-game rules are enforced based on the occurrence of the offense.\n<ul>\n<li>Ex. If someone talks about a game 4 times in their team chat during the game, they will have -4 pts (-1 per instance for 4 instances).\n<\/li><\/ul>\n<\/li>\n<li>Game remakes are subject to the severity of the influence on the game as determined by the tournament moderators.\n<\/li>\n<li>Players are not permitted to openly ask for deductions or remakes of a game in the game chat; if they feel a deduction or a remake is needed an online Tournament moderator should be contacted in Discord DMs. Doing otherwise may be considered Unfair Influence.\n<\/li>\n<li>Members of the Resistance may join the Tournament VC during assassination, but they must be muted.\n<ul>\n<li>If a Resistance team member joins VC at any time during assassination, they are no longer permitted to chat in the game.\n<\/li><\/ul>\n<\/li>\n<li>During assassination periods, the resistance players may chat in game, but if the spies ask them to stop talking, they must stop.\n<\/li>\n<li>Teams may ask for substitutes or other compensations in the case of inactive or absent players.\n<ul>\n<li>A player who has not filled out their availability sheet or otherwise communicated their availability for any games can be declared \u201cinactive\u201d\n<\/li>\n<li>A player who has missed two games that they indicated availability for and were given proper 20-hour-notice for can be declared \u201cinactive\u201d\n<\/li>\n<li>If a team member leaves or is inactive during the first two days of the tournament, they may request a permanent substitute player.\n<ul>\n<li>Substitutes will be added from the tournament substitute list and waiting list\n<\/li>\n<li>Tournament moderators will make best efforts to provide teams with a substitute whose skill level matches the skill level of the player being subbed out\n<\/li>\n<li>Substitutes will be allowed a game maximum of 4 games, OR the total maximum minus however many games were already played by the person being subbed out (whichever is fewer). (Ex. Player A plays 1 game of 5 maximum, then is subbed; Player B subs in for Player A and has a 4 game maximum)\n<\/li><\/ul>\n<\/li>\n<li>If a team member cannot come to play a match, a filler player (a player not on any team) may replace that player and earn 0 pts for the team in question.\n<\/li>\n<li>If a team member leaves or is inactive during the first half of the tournament, or there are no substitute players available, players on that team that are within 2 draft levels of the inactive player may play up to 2 games total on top of their normal game limits. These games will not earn personal points for these players, but will earn points for the team.\n<\/li><\/ul>\n<\/li>\n<li>If a tournament participant feels a deduction for another player is merited or that moderators made an incorrect ruling about a deduction, they are encouraged to bring this up in their Team Chat rather than in #tournament-chat. Players deemed to be causing excessive drama or aggression may be muted on Discord or given a deduction for flaming/toxicity.\n<\/li>\n<li><b>Start of Game:<\/b>\n<ul>\n<li>Tournament moderators will ping each team in their team chat 20 minutes prior to the scheduled start of each game\n<\/li>\n<li>Teams will be asked to submit a player and a substitute for each game in advance\n<\/li>\n<li>The player submitted in advance must play unless they are unavailable, followed by the substitute or other players. Players may not choose to play/not play depending on their opponents\n<\/li>\n<li>If no player from a team is available at the scheduled starting time, the team will have <b>5 minutes<\/b>\u00a0to provide a player\n<\/li>\n<li>After the 5 minutes, teams will have an additional 5-minute period to provide a player with -2 personal penalty for the game\n<\/li>\n<li>After 10 minutes from the scheduled start of the game, if a team is unable to provide a player, the game is considered a forfeit for that team (-2 team score penalty) and a filler player will begin the game.\n<\/li><\/ul>\n<\/li>\n<li><b>Assassination:<\/b>\n<ul>\n<li>Spies have 20 minutes from the final mission succeeding to make their shot (determined by the timestamp on \u201cMission [3/4/5] succeeded\u201d). Tournament moderators will aim to give a 10 minute, 5 minute, and 1 minute warning during the timer (Spies can also ask how much time they have left at any point during assassination). At the end of the 20 minutes, if no shot is made, the game is considered a Resistance win (this is the case even if the in-game timer fires a correct shot randomly).\n<\/li><\/ul>\n<\/li>\n<li><b>Other Notes:<\/b>\n<ul>\n<li>Rejecting on a Hammer as a Resistance role may be treated as a Gamethrowing offense.\n<\/li>\n<li>Discussing any player\u2019s Avatar during a game may be treated as an Unfair Influence offense.\n<ul>\n<li>Changing avatars mid-game may be treated as an Unfair Influence offense.\n<\/li><\/ul>\n<\/li>\n<li>Intentionally holding biases towards specific players or claiming to be doing so or discussing other players\u2019 alleged biases (\"I autores them\", \"I'm automorging you\", \u201cthey always autospy me\u201d) is treated as Unfair Influence as per rule 3B of the Site Rules. Discussion of autoressing/automorging <b>in public channels on the Discord<\/b>\u00a0may also be punished if it is judged to be damaging to tournament integrity.\n<\/li>\n<li>Players should always play to win their individual games, not play for their long-term overall tournament winrate; \u201cplaying for standings\u201d is considered a form of holding intentional bias.\n<\/li>\n<li>If there is a situation in which a player has only one non-gamethrowing action to make, such as when a player is off a passing M4 during their M5 pick, they must pick as instantly as possible, and doing otherwise may be considered a Stalling offense.\n<\/li><\/ul>\n<\/li>\n<li>Tournament rules will incur penalties based on severity.\n<\/li><\/ul>\n<div class=\"scroll\"><table class=\"dt rtab\"><thead><tr><th>Type of Offense<\/th><th>Penalty<\/th><\/tr><\/thead><tbody>\n<tr>\n<td>Late to Tournament Game (5 min buffer)<\/td>\n<td>-2 personal score for player scheduled<\/td>\n<\/tr>\n<tr>\n<td>Missing a Tournament Game (No Show after 10 minutes)<\/td>\n<td>-2 team score, -2 personal for player scheduled, sub plays at 10 mins<\/td>\n<\/tr>\n<tr>\n<td>Avoiding a Tournament Game (Active Refusal to Play)<\/td>\n<td>Disqualification, -2 personal &amp; team score<\/td>\n<\/tr>\n<tr>\n<td>Talking in Team or Public Chats about Ongoing Games<\/td>\n<td>-1 personal &amp; team score per instance<\/td>\n<\/tr>\n<tr>\n<td>Spectators messaging active players during tournament games<\/td>\n<td>Disqualification<\/td>\n<\/tr>\n<tr>\n<td>Speaking while a game is paused<\/td>\n<td>Warning (1st offense); -1 personal score (per additional offense)<\/td>\n<\/tr>\n<tr>\n<td>Joining VC while playing in a game<\/td>\n<td>-1 personal score per instance; -1 max game<\/td>\n<\/tr>\n<tr>\n<td>Purposefully breaking tournament rules<\/td>\n<td>Disqualification<\/td>\n<\/tr>\n<tr>\n<td>Threatening to ragequit from tournament<\/td>\n<td>Warning (1st offense); Disqualification<\/td>\n<\/tr>\n<tr>\n<td>Ragequit from tournament<\/td>\n<td>Disqualification + Disqualification from next tournament<\/td>\n<\/tr>\n<\/tbody><\/table><\/div>\n<ul>\n<li><a href=\"https://www.proavalon.com/forum/show/5d48ab28b2257900157c20db\" target=\"_blank\" rel=\"noopener\">Site rules<\/a>\u00a0will be maintained during the tournament.\n<ul>\n<li>Bans and warnings are subject to severity of the offense due to the tournament taking place in private rooms.\n<\/li><\/ul>\n<\/li><\/ul>\n<div class=\"scroll\"><table class=\"dt rtab\"><thead><tr><th>Type of Offense<\/th><th>Penalty<\/th><\/tr><\/thead><tbody>\n<tr>\n<td>Forbidden Language<\/td>\n<td><i>Minor Infraction:<\/i>\u00a0-1 personal per instance<br><i>Major Infraction:<\/i>\u00a0-1 personal &amp; team score per instance; -1 game max<\/td>\n<\/tr>\n<tr>\n<td>Gamethrowing<\/td>\n<td><i>Minor Infraction:<\/i>\u00a0-1 personal per instance<br><i>Major Infraction:<\/i>\u00a0-1 personal &amp; team score per instance; -1 game max<\/td>\n<\/tr>\n<tr>\n<td>Unfair Influencing<\/td>\n<td><i>Minor Infraction:<\/i>\u00a0-1 personal per instance<br><i>Major Infraction:<\/i>\u00a0-1 personal &amp; team score per instance; -1 game max<\/td>\n<\/tr>\n<tr>\n<td>Cheating<\/td>\n<td>Disqualification<\/td>\n<\/tr>\n<tr>\n<td>Stalling (continuing to hold pick for 1+ min after 3+ players and Tournament Organizer ask to move)<\/td>\n<td><i>Minor Infraction:<\/i>\u00a0-1 personal per instance<br><i>Major Infraction:<\/i>\u00a0-1 personal &amp; team score per instance; -1 game max<\/td>\n<\/tr>\n<tr>\n<td>AFK/Loss Dodge/Refusal to Play/Ragequit<\/td>\n<td>Disqualification<\/td>\n<\/tr>\n<tr>\n<td>Inappropriate Content<\/td>\n<td>Disqualification<\/td>\n<\/tr>\n<tr>\n<td>Doxxing<\/td>\n<td>Disqualification<\/td>\n<\/tr>\n<tr>\n<td>Flaming (During or After Game)<\/td>\n<td>-2 personal score; -1 game per instance;<br>-2 team score (repeat offense only)<\/td>\n<\/tr>\n<\/tbody><\/table><\/div>\n<h1>Credit<\/h1>\n<p>Thanks to Bremen, Bumfuzzle28, Jams, Manu, Maxi, Pat, Ref-Rain, Rose, SadNixon, SecretWoa, Starkrush, Wolfbloodwitch, and FeelsRiddle for their work updating the rules.<\/p>\n<p>Thanks to Besjbo, Jules, Morningcatt, and Quinn Wuest for their work on past Avalon tournaments!<\/p>", rulesDone = false;
  /* Times the rules give in a named zone (e.g. "November 28 at 1:00 PM PST") also get the viewer's own time beside them. */
  var ZOFF = { PST: -8, PDT: -7, MST: -7, MDT: -6, CST: -6, CDT: -5, EST: -5, EDT: -4, UTC: 0, GMT: 0 };
  var MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function localTimes(root) {
    var re = /\b(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})(?:\s*[-\u2013]\s*(\d{1,2}))?\b[^.;]{0,40}?)?\b(\d{1,2})(?::(\d{2}))?\s*([AP])\.?M\.?\s+(PST|PDT|MST|MDT|CST|CDT|EST|EDT|UTC|GMT)\b/gi;
    var yr = new Date(T && T.updated ? T.updated : Date.now()).getUTCFullYear();
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [], n;
    while ((n = walk.nextNode())) nodes.push(n);
    nodes.forEach(function (tn) {
      var s = tn.nodeValue, m, last = 0, f = null;
      re.lastIndex = 0;
      while ((m = re.exec(s))) {
        if (!m[1]) continue;  /* no date beside it: leave it as written */
        var h = +m[4] % 12 + (m[6].toUpperCase() === 'P' ? 12 : 0), mi = +(m[5] || 0);
        var ms = Date.UTC(yr, MON.indexOf(m[1].slice(0, 3).toLowerCase()), +(m[3] || m[2]), h - ZOFF[m[7].toUpperCase()], mi);
        f = f || document.createDocumentFragment();
        f.appendChild(document.createTextNode(s.slice(last, m.index + m[0].length)));
        var sp = document.createElement('span'); sp.className = 'loctime'; sp.setAttribute('data-ms', ms); f.appendChild(sp);
        last = m.index + m[0].length;
      }
      if (!f) return;
      f.appendChild(document.createTextNode(s.slice(last))); tn.parentNode.replaceChild(f, tn);
    });
    fillLocalTimes();
  }
  function fillLocalTimes() {
    Array.prototype.forEach.call(document.querySelectorAll('.loctime'), function (sp) {
      sp.textContent = ' / ' + when(+sp.getAttribute('data-ms') / 1000) + (tz === 'utc' ? '' : ' your time');
    });
  }
  function renderRules() {
    if (rulesDone) return;
    rulesDone = true;
    var v = $('view-rules');
    v.innerHTML = '<section class="panel rules"><div class="rhead"><h2>Rules</h2><div class="filters"><label class="sr" for="r-q">Search the rules</label><input class="in" id="r-q" type="search" placeholder="Search the rules, e.g. late, sub, bullet" autocomplete="off"><span class="sub2" id="r-n" role="status" aria-live="polite"></span></div><nav class="rnav" id="r-nav" aria-label="Rules sections"></nav></div><div id="r-body">' + RULES + '</div><p class="sub2">The same text as the tournament\'s rules document, laid out for this page.</p></section>';
    var body = $('r-body'), secs = [], curSec = null;
    /* group each heading with what follows it */
    Array.prototype.slice.call(body.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && n.tagName === 'H1') { curSec = document.createElement('section'); curSec.className = 'rsec'; curSec.id = 'r-' + secs.length; body.insertBefore(curSec, n); secs.push(curSec); }
      if (curSec && n.parentNode === body) curSec.appendChild(n);
    });
    $('r-nav').innerHTML = secs.map(function (s) { return '<a href="#rules" data-to="' + s.id + '">' + esc(s.querySelector('h1').textContent) + '</a>'; }).join('');
    Array.prototype.forEach.call($('r-nav').querySelectorAll('a'), function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); var t = $(a.getAttribute('data-to')); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    localTimes(body);
    var items = Array.prototype.slice.call(body.querySelectorAll('li, p, tr, h3'));
    function own(el) {
      if (el.tagName !== 'LI') return el.textContent;
      var s = ''; Array.prototype.forEach.call(el.childNodes, function (c) { if (!(c.nodeType === 1 && c.tagName === 'UL')) s += c.textContent; }); return s;
    }
    var texts = items.map(function (el) { return own(el).toLowerCase(); });
    function unmark() { Array.prototype.forEach.call(body.querySelectorAll('mark'), function (m) { m.replaceWith(document.createTextNode(m.textContent)); }); body.normalize(); }
    function mark(el, terms) {
      var re = new RegExp('(' + terms.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');
      var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], n;
      while ((n = walk.nextNode())) nodes.push(n);
      nodes.forEach(function (tn) {
        if (!re.test(tn.nodeValue)) return; re.lastIndex = 0;
        var f = document.createDocumentFragment(), last = 0, s = tn.nodeValue, m2;
        while ((m2 = re.exec(s))) { f.appendChild(document.createTextNode(s.slice(last, m2.index))); var mk = document.createElement('mark'); mk.textContent = m2[0]; f.appendChild(mk); last = m2.index + m2[0].length; }
        f.appendChild(document.createTextNode(s.slice(last))); tn.parentNode.replaceChild(f, tn);
      });
    }
    function search() {
      var q = $('r-q').value.trim().toLowerCase(), terms = q.split(/\s+/).filter(Boolean);
      unmark();
      Array.prototype.forEach.call(body.querySelectorAll('.rhide, .rhit'), function (e) { e.classList.remove('rhide', 'rhit'); });
      if (!terms.length) { $('r-n').textContent = ''; return; }
      var hits = 0, keep = new Set();
      items.forEach(function (el, i) {
        if (!terms.every(function (t) { return texts[i].indexOf(t) >= 0; })) return;
        hits++; el.classList.add('rhit');
        /* keep the match, everything under it, and the lines above it for context */
        keep.add(el); Array.prototype.forEach.call(el.querySelectorAll('*'), function (d) { keep.add(d); });
        for (var a = el.parentNode; a && a !== body; a = a.parentNode) keep.add(a);
        if (el.tagName === 'TR') { var hd = el.parentNode.querySelector('tr'); if (hd) { keep.add(hd); Array.prototype.forEach.call(hd.querySelectorAll('*'), function (d) { keep.add(d); }); } }
      });
      items.forEach(function (el) { if (!keep.has(el)) el.classList.add('rhide'); });
      Array.prototype.forEach.call(body.querySelectorAll('ul, .scroll'), function (u) { if (!keep.has(u)) u.classList.add('rhide'); });
      secs.forEach(function (s) { if (!keep.has(s)) s.classList.add('rhide'); });
      if (hits) mark(body, terms);
      $('r-n').textContent = hits ? hits + ' match' + (hits === 1 ? '' : 'es') : 'No matches. Every word must appear.';
    }
    var tmr = 0;
    $('r-q').addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(search, 120); });
  }

  function render(v) {
    v = v || cur;
    if (VIEWS.indexOf(v) < 0 || v === 'odds') return;
    if (v === 'rules') { renderRules(); return; }
    if (!T) { $('view-' + v).innerHTML = '<section class="panel"><p class="empty">Loading the spreadsheet…</p></section>'; return; }
    ({ standings: renderStandings, games: renderGames, players: renderPlayers, stats: renderStats, fantasy: renderFantasy, fodds: renderFOddsTab, modds: renderMOdds, draft: renderDraft })[v]();
  }
  /* Strike out replaced players' names wherever any tab shows them. */
  (function () {
    var re = /\b(TheHats|Severus)\b/i, busy = false, skip = { SCRIPT: 1, STYLE: 1, OPTION: 1, SELECT: 1, TEXTAREA: 1, S: 1, TITLE: 1 };
    function strike(root) {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), hits = [], n;
      while ((n = w.nextNode())) { if (re.test(n.nodeValue) && !(n.parentNode && skip[n.parentNode.nodeName])) hits.push(n); }
      hits.forEach(function (t) {
        var m = re.exec(t.nodeValue); if (!m) return;
        var after = t.splitText(m.index); after.splitText(m[0].length);
        var s = document.createElement('s'); s.className = 'gone'; s.title = /hats/i.test(m[0]) ? 'Replaced by AkaneSusQueen' : 'Dropped out';
        after.parentNode.replaceChild(s, after); s.appendChild(after);
      });
    }
    var mo = new MutationObserver(function () { if (busy) return; busy = true; try { strike(document.body); } finally { busy = false; } });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    strike(document.body);
  })();
  /* One time zone switch, top right, for every tab. */
  function fmtTime(ms, withDay) {
    var o = { hour: '2-digit', minute: '2-digit' }; if (withDay) o.weekday = 'short';
    if (tz === 'utc') o.timeZone = 'UTC';
    return new Date(ms).toLocaleString(undefined, o) + (tz === 'utc' ? ' UTC' : '');
  }
  window.__fmtTime = function (d) { return fmtTime(+d, false); };
  window.__fmtWhen = function (ms) { return when(+ms / 1000); };
  function showInfo() { if (T) $('datainfo').textContent = srcNote + (T.updated ? ' Updated ' + fmtTime(T.updated, true) + '.' : ''); }
  function syncTz() {
    Array.prototype.forEach.call($('tz-seg').querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === tz)); });
  }
  Array.prototype.forEach.call($('tz-seg').querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () { tz = b.getAttribute('data-v'); try { localStorage.setItem('avalon-tz', tz); } catch (e) {} syncTz(); showInfo(); render(); fillLocalTimes(); try { window.dispatchEvent(new Event('avalon-tz')); } catch (e) {} });
  });
  /* Substitutes entered under another label: shown under their own name, with the games counted as theirs. A sub's win still earns personal points (subPts, what the winning teammates got) though the sheet gives the slot 0 so the team gets nothing (user, Dec 10). */
  var SUBS = { 'no-show (skrush)': 'starkrush' }, SUBS_BY = { starkrush: 1 };
  function fixSubs(d) {
    var seen = {};
    d.games.forEach(function (g) {
      g.slots.forEach(function (sl, t) {
        var nm = SUBS[lc(sl.player || '')]; if (!nm) return;
        sl.player = nm;
        if (!sl.role || !g.winner) return;
        var spy = sides(g)[t] === 'spy', won = spy === (g.winner === 'Spies');
        var x = seen[nm] || (seen[nm] = { team: d.teams[t] ? d.teams[t].name : '', player: nm, gp: 0, w: 0, wr: 0, dp: null, dt: null, why: 'Substitute, not on a roster', score: 0, sub: true });
        if (won && !(sl.pts > 0)) { var vs = []; g.slots.forEach(function (o2, j) { if (j !== t && sides(g)[j] === sides(g)[t] && o2.pts > 0) vs.push(o2.pts); }); vs.sort(function (a, b) { return a - b; }); if (vs.length) sl.subPts = vs[Math.floor(vs.length / 2)]; }
        x.gp++; if (won) x.w++; x.score += (sl.pts || 0) + (sl.subPts || 0); x.wr = x.w / x.gp;
      });
    });
    Object.keys(seen).forEach(function (k) { if (!d.players.some(function (p) { return lc(p.player) === k; })) d.players.push(seen[k]); });
  }
  function setData(d, note) {
    if (!d || !Array.isArray(d.teams) || d.teams.length !== 6) return;
    try { fixSubs(d); } catch (e) {}
    T = d; srcNote = note;
    showInfo();
    render();
  }

  /* ---------- data: the sheet itself for the owner, the saved copy for everyone else ---------- */
  var libP = null;
  function lib() {
    if (!libP) libP = new Promise(function (ok, no) {
      if (window.XLSX) return ok(window.XLSX);
      var s = document.createElement('script'); s.src = XLSX_URL; s.onload = function () { ok(window.XLSX); }; s.onerror = no; document.head.appendChild(s);
    });
    return libP;
  }
  function findZip(x, depth) {
    if (depth > 8 || x === null || x === undefined) return '';
    if (typeof x === 'string') { var s = x.replace(/\s+/g, ''); return s.slice(0, 5) === 'UEsDB' ? s : ''; }
    if (typeof x === 'object') for (var k in x) { var r = findZip(x[k], depth + 1); if (r) return r; }
    return '';
  }
  var dbRef = null, lastSaved = '';
  function fromSheet() {
    var mp = O().getMcp ? O().getMcp() : Promise.resolve(null);
    return mp.then(function (mcp) {
      if (!mcp) return null;
      var input = { fileId: SHEET_ID, exportMimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
      var p = typeof mcp.server === 'function'
        ? Promise.resolve(mcp.server('Google Drive')).then(function (srv) { return srv.download_file_content(input); })
        : Promise.resolve(mcp.callTool('Google Drive', 'download_file_content', input));
      return Promise.all([p, lib()]).then(function (a) {
        var res = a[0], X = a[1], b64 = findZip(res && res.payload !== undefined ? res.payload : res, 0);
        if (!b64) return null;
        var d = parseTournament(X, X.read(b64, { type: 'base64' }));
        d.updated = Date.now();
        return d;
      });
    }).catch(function () { return null; });
  }
  function refresh() {
    if (document.hidden) return;
    fromSheet().then(function (d) {
      if (!d) return;
      setData(d, 'Read from the spreadsheet.');
      var key = JSON.stringify([d.teams, d.games, d.players, d.fantasy]);
      if (dbRef && key !== lastSaved) {
        lastSaved = key;
        try { Promise.resolve(dbRef.doc('sheet/latest').set({ json: JSON.stringify(d), at: d.updated })).catch(function () {}); } catch (e) {}
      }
    });
  }
  var dp = O().getDb ? O().getDb() : Promise.resolve(null);
  dp.then(function (db) {
    if (!db) return;
    try {
      db.doc('sheet/latest').onSnapshot(function (snap) {
        var v = snap && (typeof snap.data === 'function' ? snap.data() : snap);
        if (!v || typeof v.json !== 'string') return;
        try { var d = JSON.parse(v.json); lastSaved = JSON.stringify([d.teams, d.games, d.players, d.fantasy]); if (!T || (d.updated || 0) > (T.updated || 0)) setData(d, 'From the latest saved copy of the spreadsheet.'); } catch (e) {}
      }, function () {});
      dbRef = db;
    } catch (e) {}
  });
  /* The sheet as it was when this page was published, shown until a newer copy arrives. */
  var SEED = {"teams":[{"name":"🚫 Queen's Gambit Declined","pts":73,"wins":17,"roster":[{"player":"devers","gp":5},{"player":"imbapingu","gp":6},{"player":"Devil74488","gp":3},{"player":"kingsman","gp":5},{"player":"MistyTheNail","gp":5},{"player":"nyed","gp":2},{"player":"ObeyMrWalrus","gp":4},{"player":"OhBabyATripleOhhhhYeahhhh","gp":3},{"player":"SaxJon","gp":2},{"player":"sidewalkill","gp":6},{"player":"Stromblessed","gp":3},{"player":"Zee123","gp":5}]},{"name":"🗡️ Killer Instincts","pts":88,"wins":22.333,"roster":[{"player":"killer","gp":5},{"player":"AveHunter","gp":6},{"player":"gimbap","gp":3},{"player":"Jaro","gp":4},{"player":"kbizzle","gp":3},{"player":"Maximovic96","gp":6},{"player":"orgasmicoolong","gp":5},{"player":"perryy","gp":3},{"player":"Sakl","gp":4},{"player":"Spellblade","gp":4},{"player":"TrueParanormal","gp":2},{"player":"Wednesday","gp":4}]},{"name":"♟️ Queen's Gambit","pts":72,"wins":19,"roster":[{"player":"Queen00","gp":6},{"player":"wanglebangle","gp":6},{"player":"420LlamaPerci","gp":5},{"player":"benjamin172","gp":4},{"player":"carpetcat","gp":2},{"player":"GioIzHawt","gp":4},{"player":"KingGus","gp":5},{"player":"pat","gp":3},{"player":"retributionist","gp":4},{"player":"SquirlinMerlin","gp":4},{"player":"Steamkeygiveaway","gp":2},{"player":"Wrath","gp":3}]},{"name":"🎲 Game Thierry Optimal","pts":121,"wins":30.667,"roster":[{"player":"Iconic","gp":5},{"player":"FeelsRiddle","gp":6},{"player":"Armthur","gp":6},{"player":"hannah8","gp":5},{"player":"hermione","gp":5},{"player":"MuscatGrapes","gp":3},{"player":"muteevader18","gp":5},{"player":"NoLifeKing","gp":4},{"player":"Severus","gp":0},{"player":"Shaw","gp":2},{"player":"TheBlueDude7","gp":5},{"player":"Thiercy","gp":3}]},{"name":"🪽 Ruthless and Toothless","pts":94,"wins":22.667,"roster":[{"player":"Destroyerofworlds","gp":6},{"player":"Ref-Rain","gp":6},{"player":"AkaneSusQueen","gp":1},{"player":"AlanWilder","gp":5},{"player":"bystander","gp":3},{"player":"Crouton","gp":5},{"player":"Gawaine","gp":5},{"player":"Nightsnake","gp":2},{"player":"ProNub","gp":5},{"player":"Ragdoll0100","gp":4},{"player":"SecretJeb","gp":2},{"player":"TheHats","gp":1},{"player":"wolfbloodwitch","gp":4}]},{"name":"📖 Above The Rules","pts":116,"wins":28.667,"roster":[{"player":"Mick78910","gp":5},{"player":"RadiantCowbells","gp":6},{"player":"Abe","gp":3},{"player":"Autoprick","gp":4},{"player":"BasicNerd","gp":5},{"player":"Glorious","gp":3},{"player":"HONGA","gp":4},{"player":"jsm","gp":6},{"player":"Sachin151","gp":3},{"player":"SadNixon","gp":5},{"player":"ShoeFly","gp":2},{"player":"shxxx","gp":3}]}],"games":[{"label":"1","n":1,"type":"C","at":1796410800,"slots":[{"player":"sidewalkill","role":"Moregano","pts":4},{"player":"Sakl","role":"Percival","pts":4},{"player":"pat","role":"Morgana","pts":0},{"player":"hannah8","role":"Merlin","pts":4},{"player":"Destroyerofworlds","role":"Melron","pts":4},{"player":"Autoprick","role":"Assassin","pts":0}],"winner":"Resistance"},{"label":"2","n":2,"type":"R","at":1796421600,"slots":[{"player":"Zee123","role":"Resistance","pts":0},{"player":"Jaro","role":"Resistance","pts":0},{"player":"SquirlinMerlin","role":"Assassin","pts":3},{"player":"muteevader18","role":"Morgana","pts":3},{"player":"Gawaine","role":"Percival","pts":0},{"player":"SadNixon","role":"Merlin","pts":0}],"winner":"Spies"},{"label":"3","n":3,"type":"D","at":1796432400,"slots":[{"player":"SaxJon","role":"Resistance","pts":3},{"player":"perryy","role":"Morgana","pts":0},{"player":"Steamkeygiveaway","role":"Percival","pts":3},{"player":"Shaw","role":"Merlin","pts":3},{"player":"bystander","role":"Assassin","pts":0},{"player":"Sachin151","role":"Resistance","pts":3}],"winner":"Resistance"},{"label":"4","n":4,"type":"S","at":1796443200,"slots":[{"player":"imbapingu","role":"Merlin","pts":5},{"player":"orgasmicoolong","role":"Resistance","pts":5},{"player":"420LlamaPerci","role":"Assassin","pts":0},{"player":"Iconic","role":"Percival","pts":5},{"player":"Ref-Rain","role":"Morgana","pts":0},{"player":"jsm","role":"Resistance","pts":5}],"winner":"Resistance"},{"label":"5","n":5,"type":"S","at":1796479200,"slots":[{"player":"imbapingu","role":"Morgana","pts":0},{"player":"Maximovic96","role":"Resistance","pts":5},{"player":"No-show (skrush)","role":"Percival","pts":0},{"player":"Armthur","role":"Resistance","pts":5},{"player":"Ref-Rain","role":"Assassin","pts":0},{"player":"jsm","role":"Merlin","pts":5}],"winner":"Resistance"},{"label":"6","n":6,"type":"R","at":1796486400,"slots":[{"player":"OhBabyATripleOhhhhYeahhhh","role":"Resistance","pts":0},{"player":"gimbap","role":"Morgana","pts":3},{"player":"benjamin172","role":"Percival","pts":0},{"player":"TheBlueDude7","role":"Assassin","pts":3},{"player":"wolfbloodwitch","role":"Resistance","pts":0},{"player":"shxxx","role":"Merlin","pts":0}],"winner":"Spies"},{"label":"7","n":7,"type":"S","at":1796493600,"slots":[{"player":"Zee123","role":"Percival","pts":0},{"player":"Maximovic96","role":"Resistance","pts":0},{"player":"pat","role":"Morgana","pts":5},{"player":"FeelsRiddle","role":"Assassin","pts":5},{"player":"Ref-Rain","role":"Resistance","pts":0},{"player":"BasicNerd","role":"Merlin","pts":0}],"winner":"Spies"},{"label":"8","n":8,"type":"V+","at":1796500800,"slots":[{"player":"nyed","role":"Morgana","pts":0},{"player":"AveHunter","role":"Resistance","pts":5},{"player":"Queen00","role":"Resistance","pts":5},{"player":"Armthur","role":"Percival","pts":5},{"player":"Destroyerofworlds","role":"Merlin","pts":5},{"player":"Autoprick","role":"Assassin","pts":0}],"winner":"Resistance"},{"label":"9","n":9,"type":"N","at":1796511600,"slots":[{"player":"kingsman","role":"Resistance","pts":0},{"player":"TrueParanormal","role":"Percival","pts":0},{"player":"carpetcat","role":"Resistance","pts":0},{"player":"MuscatGrapes","role":"Merlin","pts":0},{"player":"Ragdoll0100","role":"Assassin","pts":2},{"player":"ShoeFly","role":"Morgana","pts":2}],"winner":"Spies"},{"label":"10","n":10,"type":"R","at":1796518800,"slots":[{"player":"kingsman","role":"Merlin","pts":0},{"player":"Sakl","role":"Morgana","pts":3},{"player":"GioIzHawt","role":"Resistance","pts":0},{"player":"muteevader18","role":"Assassin","pts":3},{"player":"AlanWilder","role":"Percival","pts":0},{"player":"Glorious","role":"Resistance","pts":0}],"winner":"Spies"},{"label":"11","n":11,"type":"D","at":1796569200,"slots":[{"player":"kingsman","role":"Assassin","pts":3},{"player":"Wednesday","role":"Resistance","pts":0},{"player":"KingGus","role":"Merlin","pts":0},{"player":"Thiercy","role":"Morgana","pts":3},{"player":"SecretJeb","role":"Percival","pts":0},{"player":"Glorious","role":"Resistance","pts":0}],"winner":"Spies"},{"label":"12","n":12,"type":"V","at":1796576400,"slots":[{"player":"devers","role":"Morgana","pts":4},{"player":"kbizzle","role":"Merlin","pts":0},{"player":"SquirlinMerlin","role":"Percival","pts":0},{"player":"NoLifeKing","role":"Assassin","pts":4},{"player":"wolfbloodwitch","role":"Resistance","pts":0},{"player":"BasicNerd","role":"Resistance","pts":0}],"winner":"Spies"},{"label":"13","n":13,"type":"S","at":1796583600,"slots":[{"player":"Zee123","role":"Merlin","pts":0},{"player":"Maximovic96","role":"Resistance","pts":0},{"player":"Queen00","role":"Percival","pts":0},{"player":"Armthur","role":"Morgana","pts":5},{"player":"Destroyerofworlds","role":"Resistance","pts":0},{"player":"RadiantCowbells","role":"Assassin","pts":5}],"winner":"Spies"},{"label":"14","n":14,"type":"R","at":1796590800,"slots":[{"player":"Stromblessed","role":"Morgana","pts":0},{"player":"Spellblade","role":"Resistance","pts":3},{"player":"SquirlinMerlin","role":"Assassin","pts":0},{"player":"hannah8","role":"Percival","pts":3},{"player":"bystander","role":"Merlin","pts":3},{"player":"BasicNerd","role":"Resistance","pts":3}],"winner":"Resistance"},{"label":"15","n":15,"type":"C","at":1796601600,"slots":[{"player":"sidewalkill","role":"Assassin","pts":4},{"player":"TrueParanormal","role":"Merlin","pts":0},{"player":"Queen00","role":"Moregano","pts":0},{"player":"hannah8","role":"Percival","pts":0},{"player":"TheHats","role":"Melron","pts":0},{"player":"Mick78910","role":"Morgana","pts":4}],"winner":"Spies"},{"label":"16","n":16,"type":"R","at":1796608800,"slots":[{"player":"ObeyMrWalrus","role":"Resistance","pts":0},{"player":"perryy","role":"Morgana","pts":3},{"player":"420LlamaPerci","role":"Merlin","pts":0},{"player":"muteevader18","role":"Percival","pts":0},{"player":"Gawaine","role":"Assassin","pts":3},{"player":"Sachin151","role":"Resistance","pts":0}],"winner":"Spies"},{"label":"17","n":17,"type":"R","at":1796652000,"slots":[{"player":"OhBabyATripleOhhhhYeahhhh","role":"Percival","pts":0},{"player":"gimbap","role":"Resistance","pts":0},{"player":"KingGus","role":"Morgana","pts":3},{"player":"TheBlueDude7","role":"Resistance","pts":0},{"player":"ProNub","role":"Merlin","pts":0},{"player":"shxxx","role":"Assassin","pts":3}],"winner":"Spies"},{"label":"18","n":18,"type":"N","at":1796662800,"slots":[{"player":"OhBabyATripleOhhhhYeahhhh","role":"Resistance","pts":0},{"player":"Jaro","role":"Resistance","pts":0},{"player":"Steamkeygiveaway","role":"Percival","pts":0},{"player":"MuscatGrapes","role":"Morgana","pts":2},{"player":"Nightsnake","role":"Merlin","pts":0},{"player":"Mick78910","role":"Assassin","pts":2}],"winner":"Spies"},{"label":"19A","n":19,"type":"B","at":1796673600,"slots":[{"player":"Stromblessed","role":"Resistance","pts":0},{"player":"perryy","role":"Merlin","pts":0},{"player":"420LlamaPerci","role":"Assassin","pts":1},{"player":"hermione","role":"Morgana","pts":1},{"player":"wolfbloodwitch","role":"Percival","pts":0},{"player":"Mick78910","role":"Resistance","pts":0}],"winner":"Spies"},{"label":"19B","n":19,"type":"B","at":1796673600,"slots":[{"player":"Stromblessed","role":"Resistance","pts":1},{"player":"perryy","role":"Merlin","pts":1},{"player":"420LlamaPerci","role":"Percival","pts":2},{"player":"hermione","role":"Morgana","pts":0},{"player":"wolfbloodwitch","role":"Resistance","pts":1},{"player":"Mick78910","role":"Assassin","pts":0}],"winner":"Resistance"},{"label":"19C","n":19,"type":"B","at":1796673600,"slots":[{"player":"Stromblessed","role":"Percival","pts":2},{"player":"perryy","role":"Assassin","pts":0},{"player":"420LlamaPerci","role":"Morgana","pts":0},{"player":"hermione","role":"Resistance","pts":2},{"player":"wolfbloodwitch","role":"Merlin","pts":2},{"player":"Mick78910","role":"Resistance","pts":1}],"winner":"Resistance"},{"label":"20","n":20,"type":"S","at":1796684400,"slots":[{"player":"sidewalkill","role":"Resistance","pts":5},{"player":"AveHunter","role":"Morgana","pts":0},{"player":"420LlamaPerci","role":"Assassin","pts":0},{"player":"FeelsRiddle","role":"Percival","pts":5},{"player":"Destroyerofworlds","role":"Merlin","pts":5},{"player":"jsm","role":"Resistance","pts":5}],"winner":"Resistance"},{"label":"21","n":21,"type":"R","at":1796742000,"slots":[{"player":"kingsman","role":"Resistance","pts":0},{"player":"Jaro","role":"Assassin","pts":3},{"player":"KingGus","role":"Merlin","pts":0},{"player":"TheBlueDude7","role":"Percival","pts":0},{"player":"AkaneSusQueen","role":"Resistance","pts":0},{"player":"Sachin151","role":"Morgana","pts":3}],"winner":"Spies"},{"label":"22","n":22,"type":"D","at":1796752800,"slots":[{"player":"Devil74488","role":"Resistance","pts":0},{"player":"Jaro","role":"Resistance","pts":0},{"player":"Wrath","role":"Merlin","pts":0},{"player":"TheBlueDude7","role":"Percival","pts":0},{"player":"ProNub","role":"Morgana","pts":3},{"player":"HONGA","role":"Assassin","pts":3}],"winner":"Spies"},{"label":"23","n":23,"type":"R","at":1796763600,"slots":[{"player":"MistyTheNail","role":"Resistance","pts":3},{"player":"killer","role":"Assassin","pts":0},{"player":"benjamin172","role":"Merlin","pts":3},{"player":"hannah8","role":"Resistance","pts":3},{"player":"wolfbloodwitch","role":"Morgana","pts":0},{"player":"Abe","role":"Percival","pts":3}],"winner":"Resistance"},{"label":"24","n":24,"type":"A","at":1796774400,"slots":[{"player":"Zee123","role":"Resistance","pts":0},{"player":"AveHunter","role":"Resistance","pts":0},{"player":"GioIzHawt","role":"Morgana","pts":4},{"player":"hermione","role":"Percival","pts":0},{"player":"Crouton","role":"Merlin","pts":0},{"player":"BasicNerd","role":"Assassin","pts":4}],"winner":"Spies"},{"label":"25A","n":25,"type":"B","at":1796832000,"slots":[{"player":"devers","role":"Resistance","pts":1},{"player":"kbizzle","role":"Morgana","pts":0},{"player":"SquirlinMerlin","role":"Percival","pts":1},{"player":"NoLifeKing","role":"Assassin","pts":0},{"player":"ProNub","role":"Resistance","pts":1},{"player":"HONGA","role":"Merlin","pts":1}],"winner":"Resistance"},{"label":"25B","n":25,"type":"B","at":1796832000,"slots":[{"player":"devers","role":"Morgana","pts":0},{"player":"kbizzle","role":"Resistance","pts":1},{"player":"SquirlinMerlin","role":"Assassin","pts":0},{"player":"NoLifeKing","role":"Merlin","pts":1},{"player":"ProNub","role":"Percival","pts":2},{"player":"HONGA","role":"Resistance","pts":2}],"winner":"Resistance"},{"label":"25C","n":25,"type":"B","at":1796832000,"slots":[{"player":"devers","role":"Merlin","pts":2},{"player":"kbizzle","role":"Resistance","pts":2},{"player":"SquirlinMerlin","role":"Percival","pts":2},{"player":"NoLifeKing","role":"Assassin","pts":0},{"player":"ProNub","role":"Resistance","pts":2},{"player":"HONGA","role":"Morgana","pts":0}],"winner":"Resistance"},{"label":"26","n":26,"type":"S","at":1796842800,"slots":[{"player":"imbapingu","role":"Percival","pts":5},{"player":"killer","role":"Merlin","pts":5},{"player":"420LlamaPerci","role":"Morgana","pts":0},{"player":"Armthur","role":"Assassin","pts":0},{"player":"Destroyerofworlds","role":"Resistance","pts":5},{"player":"RadiantCowbells","role":"Resistance","pts":5}],"winner":"Resistance"},{"label":"27","n":27,"type":"R","at":1796853600,"slots":[{"player":"MistyTheNail","role":"Resistance","pts":3},{"player":"Spellblade","role":"Merlin","pts":3},{"player":"Wrath","role":"Assassin","pts":0},{"player":"hannah8","role":"Resistance","pts":3},{"player":"Nightsnake","role":"Morgana","pts":0},{"player":"Glorious","role":"Percival","pts":3}],"winner":"Resistance"},{"label":"28","n":28,"type":"A","at":1796864400,"slots":[{"player":"ObeyMrWalrus","role":"Resistance","pts":0},{"player":"Sakl","role":"Resistance","pts":0},{"player":"retributionist","role":"Merlin","pts":0},{"player":"TheBlueDude7","role":"Morgana","pts":4},{"player":"Gawaine","role":"Assassin","pts":4},{"player":"Mick78910","role":"Percival","pts":0}],"winner":"Spies"},{"label":"29","n":29,"type":"V","at":1796925600,"slots":[{"player":"nyed","role":"Percival","pts":0},{"player":"kbizzle","role":"Merlin","pts":0},{"player":"wanglebangle","role":"Assassin","pts":4},{"player":"NoLifeKing","role":"Morgana","pts":4},{"player":"Ragdoll0100","role":"Resistance","pts":0},{"player":"Autoprick","role":"Resistance","pts":0}],"winner":"Spies"},{"label":"30A","n":30,"type":"B","at":1796936400,"slots":[{"player":"Stromblessed","role":"Merlin","pts":0},{"player":"AveHunter","role":"Assassin","pts":1},{"player":"benjamin172","role":"Percival","pts":0},{"player":"hermione","role":"Resistance","pts":0},{"player":"Gawaine","role":"Resistance","pts":0},{"player":"Mick78910","role":"Morgana","pts":1}],"winner":"Spies"},{"label":"30B","n":30,"type":"B","at":1796936400,"slots":[{"player":"Stromblessed","role":"Resistance","pts":1},{"player":"AveHunter","role":"Assassin","pts":0},{"player":"benjamin172","role":"Percival","pts":1},{"player":"hermione","role":"Morgana","pts":0},{"player":"Gawaine","role":"Resistance","pts":1},{"player":"Mick78910","role":"Merlin","pts":2}],"winner":"Resistance"},{"label":"30C","n":30,"type":"B","at":1796936400,"slots":[{"player":"Stromblessed","role":"Percival","pts":0},{"player":"AveHunter","role":"Morgana","pts":2},{"player":"benjamin172","role":"Merlin","pts":0},{"player":"hermione","role":"Resistance","pts":0},{"player":"Gawaine","role":"Resistance","pts":0},{"player":"Mick78910","role":"Assassin","pts":2}],"winner":"Spies"},{"label":"31","n":31,"type":"R","at":1796947200,"slots":[{"player":"MistyTheNail","role":"Resistance","pts":0},{"player":"Spellblade","role":"Percival","pts":0},{"player":"carpetcat","role":"Assassin","pts":3},{"player":"muteevader18","role":"Morgana","pts":3},{"player":"AlanWilder","role":"Resistance","pts":0},{"player":"ShoeFly","role":"Merlin","pts":0}],"winner":"Spies"},{"label":"32","n":32,"type":"S","at":1796958000,"slots":[{"player":"MistyTheNail","role":"Resistance","pts":0},{"player":"orgasmicoolong","role":"Percival","pts":0},{"player":"wanglebangle","role":"Morgana","pts":5},{"player":"Iconic","role":"Assassin","pts":5},{"player":"Crouton","role":"Merlin","pts":0},{"player":"jsm","role":"Resistance","pts":0}],"winner":"Spies"},{"label":"33","n":33,"type":"R","at":1797004800,"slots":[{"player":"MistyTheNail","role":"Resistance","pts":0},{"player":"gimbap","role":"Percival","pts":0},{"player":"benjamin172","role":"Merlin","pts":0},{"player":"Thiercy","role":"Morgana","pts":3},{"player":"ProNub","role":"Resistance","pts":0},{"player":"Autoprick","role":"Assassin","pts":3}],"winner":"Spies"},{"label":"34","n":34,"type":"A","at":1797015600,"slots":[{"player":"Devil74488","role":"Morgana","pts":0},{"player":"killer","role":"Assassin","pts":0},{"player":"pat","role":"Percival","pts":4},{"player":"hermione","role":"Resistance","pts":4},{"player":"ProNub","role":"Merlin","pts":4},{"player":"BasicNerd","role":"Resistance","pts":4}],"winner":"Resistance"},{"label":"35","n":35,"type":"S","at":1797026400,"slots":[{"player":"sidewalkill","role":"Assassin","pts":5},{"player":"Spellblade","role":"Morgana","pts":5},{"player":"wanglebangle","role":"Merlin","pts":0},{"player":"Iconic","role":"Resistance","pts":0},{"player":"Gawaine","role":"Resistance","pts":0},{"player":"RadiantCowbells","role":"Percival","pts":0}],"winner":"Spies"},{"label":"36A","n":36,"type":"B","at":1797037200,"slots":[{"player":"devers","role":"Merlin","pts":0},{"player":"orgasmicoolong","role":"Resistance","pts":0},{"player":"retributionist","role":"Assassin","pts":1},{"player":"hermione","role":"Morgana","pts":1},{"player":"AlanWilder","role":"Percival","pts":0},{"player":"Abe","role":"Resistance","pts":0}],"winner":"Spies"},{"label":"36B","n":36,"type":"B","at":1797037200,"slots":[{"player":"devers","role":"Resistance","pts":0},{"player":"orgasmicoolong","role":"Merlin","pts":0},{"player":"retributionist","role":"Morgana","pts":2},{"player":"hermione","role":"Resistance","pts":0},{"player":"AlanWilder","role":"Percival","pts":0},{"player":"Abe","role":"Assassin","pts":1}],"winner":"Spies"},{"label":"36C","n":36,"type":"B","at":1797037200,"slots":[{"player":"devers","role":"Resistance","pts":1},{"player":"orgasmicoolong","role":"Merlin","pts":1},{"player":"retributionist","role":"Resistance","pts":2},{"player":"hermione","role":"Morgana","pts":0},{"player":"AlanWilder","role":"Assassin","pts":0},{"player":"Abe","role":"Percival","pts":2}],"winner":"Resistance"},{"label":"37","n":37,"type":"R","at":1797048000,"slots":[{"player":"Zee123","role":"Morgana","pts":0},{"player":"Wednesday","role":"Resistance","pts":3},{"player":"GioIzHawt","role":"Percival","pts":3},{"player":"muteevader18","role":"Resistance","pts":3},{"player":"SecretJeb","role":"Merlin","pts":3},{"player":"SadNixon","role":"Assassin","pts":0}],"winner":"Resistance"},{"label":"38","n":38,"type":"A+","at":1797094800,"slots":[{"player":"devers","role":"Assassin","pts":5},{"player":"orgasmicoolong","role":"Resistance","pts":0},{"player":"Queen00","role":"Percival","pts":0},{"player":"FeelsRiddle","role":"Resistance","pts":0},{"player":"Crouton","role":"Merlin","pts":0},{"player":"SadNixon","role":"Morgana","pts":5}],"winner":"Spies"},{"label":"39","n":39,"type":"R","at":1797102000,"slots":[{"player":"devers","role":"Assassin","pts":0},{"player":"killer","role":"Resistance","pts":3},{"player":"Wrath","role":"Morgana","pts":0},{"player":"NoLifeKing","role":"Resistance","pts":3},{"player":"AlanWilder","role":"Merlin","pts":3},{"player":"HONGA","role":"Percival","pts":3}],"winner":"Resistance"},{"label":"40","n":40,"type":"S","at":1797109200,"slots":[{"player":"imbapingu","role":"Resistance","pts":5},{"player":"Maximovic96","role":"Merlin","pts":5},{"player":"Queen00","role":"Morgana","pts":0},{"player":"FeelsRiddle","role":"Assassin","pts":0},{"player":"Crouton","role":"Percival","pts":5},{"player":"RadiantCowbells","role":"Resistance","pts":5}],"winner":"Resistance"},{"label":"41","n":41,"type":"D+","at":1797116400,"slots":[{"player":"Devil74488","role":"Morgana","pts":0},{"player":"Wednesday","role":"Percival","pts":4},{"player":"KingGus","role":"Merlin","pts":4},{"player":"MuscatGrapes","role":"Resistance","pts":4},{"player":"Ragdoll0100","role":"Resistance","pts":4},{"player":"HONGA","role":"Assassin","pts":0}],"winner":"Resistance"},{"label":"42","n":42,"type":"V","at":1797127200,"slots":[{"player":"ObeyMrWalrus","role":"Resistance","pts":0},{"player":"Sakl","role":"Morgana","pts":4},{"player":"wanglebangle","role":"Merlin","pts":0},{"player":"Iconic","role":"Percival","pts":0},{"player":"Ragdoll0100","role":"Assassin","pts":4},{"player":"SadNixon","role":"Resistance","pts":0}],"winner":"Spies"},{"label":"43","n":43,"type":"R","at":1797134400,"slots":[{"player":"SaxJon","role":"Resistance","pts":0},{"player":"Wednesday","role":"Morgana","pts":3},{"player":"GioIzHawt","role":"Assassin","pts":3},{"player":"Shaw","role":"Percival","pts":0},{"player":"bystander","role":"Resistance","pts":0},{"player":"Abe","role":"Merlin","pts":0}],"winner":"Spies"},{"label":"44","n":44,"type":"R","at":1797177600,"slots":[{"player":"kingsman","role":"Morgana","pts":0},{"player":"killer","role":"Merlin","pts":3},{"player":"KingGus","role":"Percival","pts":3},{"player":"Thiercy","role":"Assassin","pts":0},{"player":"Crouton","role":"Resistance","pts":3},{"player":"shxxx","role":"Resistance","pts":3}],"winner":"Resistance"},{"label":"45","n":45,"type":"C","at":1797184800,"slots":[{"player":"ObeyMrWalrus","role":"Percival","pts":0},{"player":"AveHunter","role":"Moregano","pts":0},{"player":"retributionist","role":"Melron","pts":0},{"player":"Iconic","role":"Merlin","pts":0},{"player":"AlanWilder","role":"Assassin","pts":4},{"player":"SadNixon","role":"Morgana","pts":4}],"winner":"Spies"},{"label":"46A","n":46,"type":"B+","at":1797192000,"slots":[{"player":"sidewalkill","role":"Morgana","pts":0},{"player":"Maximovic96","role":"Percival","pts":2},{"player":"retributionist","role":"Assassin","pts":0},{"player":"FeelsRiddle","role":"Resistance","pts":2},{"player":"Ref-Rain","role":"Resistance","pts":2},{"player":"RadiantCowbells","role":"Merlin","pts":2}],"winner":"Resistance"},{"label":"46B","n":46,"type":"B+","at":1797192000,"slots":[{"player":"sidewalkill","role":"Percival","pts":0},{"player":"Maximovic96","role":"Merlin","pts":0},{"player":"retributionist","role":"Assassin","pts":2},{"player":"FeelsRiddle","role":"Resistance","pts":0},{"player":"Ref-Rain","role":"Resistance","pts":0},{"player":"RadiantCowbells","role":"Morgana","pts":2}],"winner":"Spies"},{"label":"46C","n":46,"type":"B+","at":1797192000,"slots":[{"player":"sidewalkill","role":"Merlin","pts":0},{"player":"Maximovic96","role":"Percival","pts":0},{"player":"retributionist","role":"Resistance","pts":0},{"player":"FeelsRiddle","role":"Resistance","pts":0},{"player":"Ref-Rain","role":"Morgana","pts":2},{"player":"RadiantCowbells","role":"Assassin","pts":3}],"winner":"Spies"},{"label":"47","n":47,"type":"V+","at":1797199200,"slots":[{"player":"imbapingu","role":"Merlin","pts":5},{"player":"Maximovic96","role":"Assassin","pts":0},{"player":"wanglebangle","role":"Resistance","pts":5},{"player":"Armthur","role":"Resistance","pts":5},{"player":"Ref-Rain","role":"Percival","pts":5},{"player":"jsm","role":"Morgana","pts":0}],"winner":"Resistance"},{"label":"48","n":48,"type":"S+","at":1797206400,"slots":[{"player":"imbapingu","role":"Morgana","pts":0},{"player":"orgasmicoolong","role":"Resistance","pts":6},{"player":"wanglebangle","role":"Assassin","pts":0},{"player":"Armthur","role":"Merlin","pts":6},{"player":"Destroyerofworlds","role":"Percival","pts":6},{"player":"jsm","role":"Resistance","pts":6}],"winner":"Resistance"},{"label":"49","n":49,"type":"S+","at":1797206400,"slots":[{"player":"sidewalkill","role":"Resistance","pts":6},{"player":"AveHunter","role":"Morgana","pts":0},{"player":"Queen00","role":"Assassin","pts":0},{"player":"FeelsRiddle","role":"Resistance","pts":6},{"player":"Ref-Rain","role":"Percival","pts":6},{"player":"RadiantCowbells","role":"Merlin","pts":6}],"winner":"Resistance"}],"players":[{"team":"🚫 Queen's Gambit Declined","player":"devers","gp":5,"w":3,"wr":0.6,"dp":null,"dt":null,"why":"","score":13},{"team":"🚫 Queen's Gambit Declined","player":"imbapingu","gp":6,"w":4,"wr":0.6666666667,"dp":null,"dt":null,"why":"","score":20},{"team":"🚫 Queen's Gambit Declined","player":"Devil74488","gp":3,"w":0,"wr":0,"dp":null,"dt":null,"why":"","score":0},{"team":"🚫 Queen's Gambit Declined","player":"kingsman","gp":5,"w":1,"wr":0.2,"dp":null,"dt":null,"why":"","score":3},{"team":"🚫 Queen's Gambit Declined","player":"MistyTheNail","gp":5,"w":2,"wr":0.4,"dp":null,"dt":null,"why":"","score":6},{"team":"🚫 Queen's Gambit Declined","player":"nyed","gp":2,"w":0,"wr":0,"dp":null,"dt":null,"why":"","score":0},{"team":"🚫 Queen's Gambit Declined","player":"ObeyMrWalrus","gp":4,"w":0,"wr":0,"dp":null,"dt":null,"why":"","score":0},{"team":"🚫 Queen's Gambit Declined","player":"OhBabyATripleOhhhhYeahhhh","gp":3,"w":0,"wr":0,"dp":null,"dt":null,"why":"","score":0},{"team":"🚫 Queen's Gambit Declined","player":"SaxJon","gp":2,"w":1,"wr":0.5,"dp":null,"dt":null,"why":"","score":3},{"team":"🚫 Queen's Gambit Declined","player":"sidewalkill","gp":6,"w":5,"wr":0.8333333333,"dp":null,"dt":null,"why":"","score":24},{"team":"🚫 Queen's Gambit Declined","player":"Stromblessed","gp":3,"w":1,"wr":0.3333333333,"dp":null,"dt":null,"why":"","score":4},{"team":"🚫 Queen's Gambit Declined","player":"Zee123","gp":5,"w":0,"wr":0,"dp":-2,"dt":null,"why":"Game 2: Toxicity/postgame flame","score":-2},{"team":"🗡️ Killer Instincts","player":"killer","gp":5,"w":3,"wr":0.6,"dp":null,"dt":null,"why":"","score":11},{"team":"🗡️ Killer Instincts","player":"AveHunter","gp":6,"w":1.666666667,"wr":0.2777777778,"dp":null,"dt":null,"why":"","score":8},{"team":"🗡️ Killer Instincts","player":"gimbap","gp":3,"w":1,"wr":0.3333333333,"dp":null,"dt":null,"why":"","score":3},{"team":"🗡️ Killer Instincts","player":"Jaro","gp":4,"w":1,"wr":0.25,"dp":null,"dt":null,"why":"","score":3},{"team":"🗡️ Killer Instincts","player":"kbizzle","gp":3,"w":0.6666666667,"wr":0.2222222222,"dp":null,"dt":null,"why":"","score":3},{"team":"🗡️ Killer Instincts","player":"Maximovic96","gp":6,"w":2.333333333,"wr":0.3888888889,"dp":null,"dt":null,"why":"","score":12},{"team":"🗡️ Killer Instincts","player":"orgasmicoolong","gp":5,"w":2.333333333,"wr":0.4666666667,"dp":null,"dt":null,"why":"","score":12},{"team":"🗡️ Killer Instincts","player":"perryy","gp":3,"w":1.333333333,"wr":0.4444444444,"dp":null,"dt":null,"why":"","score":4},{"team":"🗡️ Killer Instincts","player":"Sakl","gp":4,"w":3,"wr":0.75,"dp":null,"dt":null,"why":"","score":11},{"team":"🗡️ Killer Instincts","player":"Spellblade","gp":4,"w":3,"wr":0.75,"dp":null,"dt":null,"why":"","score":11},{"team":"🗡️ Killer Instincts","player":"TrueParanormal","gp":2,"w":0,"wr":0,"dp":null,"dt":null,"why":"","score":0},{"team":"🗡️ Killer Instincts","player":"Wednesday","gp":4,"w":3,"wr":0.75,"dp":null,"dt":null,"why":"","score":10},{"team":"♟️ Queen's Gambit","player":"Queen00","gp":6,"w":1,"wr":0.1666666667,"dp":null,"dt":null,"why":"","score":5},{"team":"♟️ Queen's Gambit","player":"wanglebangle","gp":6,"w":3,"wr":0.5,"dp":null,"dt":null,"why":"","score":14},{"team":"♟️ Queen's Gambit","player":"420LlamaPerci","gp":5,"w":0.6666666667,"wr":0.1333333333,"dp":null,"dt":null,"why":"","score":3},{"team":"♟️ Queen's Gambit","player":"benjamin172","gp":4,"w":1.333333333,"wr":0.3333333333,"dp":null,"dt":null,"why":"","score":4},{"team":"♟️ Queen's Gambit","player":"carpetcat","gp":2,"w":1,"wr":0.5,"dp":null,"dt":null,"why":"","score":3},{"team":"♟️ Queen's Gambit","player":"GioIzHawt","gp":4,"w":3,"wr":0.75,"dp":null,"dt":null,"why":"","score":10},{"team":"♟️ Queen's Gambit","player":"KingGus","gp":5,"w":3,"wr":0.6,"dp":null,"dt":null,"why":"","score":10},{"team":"♟️ Queen's Gambit","player":"pat","gp":3,"w":2,"wr":0.6666666667,"dp":null,"dt":-2,"why":"Game 5: No-show","score":7},{"team":"♟️ Queen's Gambit","player":"retributionist","gp":4,"w":1.333333333,"wr":0.3333333333,"dp":null,"dt":null,"why":"","score":7},{"team":"♟️ Queen's Gambit","player":"SquirlinMerlin","gp":4,"w":1.666666667,"wr":0.4166666667,"dp":null,"dt":null,"why":"","score":6},{"team":"♟️ Queen's Gambit","player":"Steamkeygiveaway","gp":2,"w":1,"wr":0.5,"dp":null,"dt":null,"why":"","score":3},{"team":"♟️ Queen's Gambit","player":"Wrath","gp":3,"w":0,"wr":0,"dp":null,"dt":null,"why":"","score":0},{"team":"🎲 Game Thierry Optimal","player":"Iconic","gp":5,"w":2,"wr":0.4,"dp":null,"dt":null,"why":"","score":10},{"team":"🎲 Game Thierry Optimal","player":"FeelsRiddle","gp":6,"w":3.333333333,"wr":0.5555555556,"dp":null,"dt":null,"why":"","score":18},{"team":"🎲 Game Thierry Optimal","player":"Armthur","gp":6,"w":5,"wr":0.8333333333,"dp":null,"dt":null,"why":"","score":26},{"team":"🎲 Game Thierry Optimal","player":"hannah8","gp":5,"w":4,"wr":0.8,"dp":null,"dt":null,"why":"","score":13},{"team":"🎲 Game Thierry Optimal","player":"hermione","gp":5,"w":2,"wr":0.4,"dp":null,"dt":null,"why":"","score":8},{"team":"🎲 Game Thierry Optimal","player":"MuscatGrapes","gp":3,"w":2,"wr":0.6666666667,"dp":null,"dt":null,"why":"","score":6},{"team":"🎲 Game Thierry Optimal","player":"muteevader18","gp":5,"w":4,"wr":0.8,"dp":null,"dt":null,"why":"","score":12},{"team":"🎲 Game Thierry Optimal","player":"NoLifeKing","gp":4,"w":3.333333333,"wr":0.8333333333,"dp":null,"dt":null,"why":"","score":12},{"team":"🎲 Game Thierry Optimal","player":"Severus","gp":0,"w":0,"wr":0,"dp":null,"dt":null,"why":"","score":0},{"team":"🎲 Game Thierry Optimal","player":"Shaw","gp":2,"w":1,"wr":0.5,"dp":null,"dt":null,"why":"","score":3},{"team":"🎲 Game Thierry Optimal","player":"TheBlueDude7","gp":5,"w":2,"wr":0.4,"dp":null,"dt":null,"why":"","score":7},{"team":"🎲 Game Thierry Optimal","player":"Thiercy","gp":3,"w":2,"wr":0.6666666667,"dp":null,"dt":null,"why":"","score":6},{"team":"🪽 Ruthless and Toothless","player":"Destroyerofworlds","gp":6,"w":5,"wr":0.8333333333,"dp":null,"dt":null,"why":"","score":25},{"team":"🪽 Ruthless and Toothless","player":"Ref-Rain","gp":6,"w":2.666666667,"wr":0.4444444444,"dp":null,"dt":null,"why":"","score":15},{"team":"🪽 Ruthless and Toothless","player":"AkaneSusQueen","gp":1,"w":0,"wr":0,"dp":null,"dt":null,"why":"","score":0},{"team":"🪽 Ruthless and Toothless","player":"AlanWilder","gp":5,"w":2,"wr":0.4,"dp":null,"dt":null,"why":"","score":7},{"team":"🪽 Ruthless and Toothless","player":"bystander","gp":3,"w":1,"wr":0.3333333333,"dp":null,"dt":null,"why":"","score":3},{"team":"🪽 Ruthless and Toothless","player":"Crouton","gp":5,"w":2,"wr":0.4,"dp":null,"dt":null,"why":"","score":8},{"team":"🪽 Ruthless and Toothless","player":"Gawaine","gp":5,"w":2.333333333,"wr":0.4666666667,"dp":null,"dt":null,"why":"","score":8},{"team":"🪽 Ruthless and Toothless","player":"Nightsnake","gp":2,"w":0,"wr":0,"dp":-1,"dt":null,"why":"Game 18: Talking in team chat","score":-1},{"team":"🪽 Ruthless and Toothless","player":"ProNub","gp":5,"w":3,"wr":0.6,"dp":null,"dt":null,"why":"","score":12},{"team":"🪽 Ruthless and Toothless","player":"Ragdoll0100","gp":4,"w":3,"wr":0.75,"dp":null,"dt":null,"why":"","score":10},{"team":"🪽 Ruthless and Toothless","player":"SecretJeb","gp":2,"w":1,"wr":0.5,"dp":null,"dt":null,"why":"","score":3},{"team":"🪽 Ruthless and Toothless","player":"TheHats","gp":1,"w":0,"wr":0,"dp":null,"dt":null,"why":"","score":0},{"team":"🪽 Ruthless and Toothless","player":"wolfbloodwitch","gp":4,"w":0.6666666667,"wr":0.1666666667,"dp":null,"dt":null,"why":"","score":3},{"team":"📖 Above The Rules","player":"Mick78910","gp":5,"w":3.333333333,"wr":0.6666666667,"dp":null,"dt":null,"why":"","score":12},{"team":"📖 Above The Rules","player":"RadiantCowbells","gp":6,"w":5,"wr":0.8333333333,"dp":-1,"dt":null,"why":"Game 35: Unfair influence","score":27},{"team":"📖 Above The Rules","player":"Abe","gp":3,"w":1.666666667,"wr":0.5555555556,"dp":null,"dt":null,"why":"","score":6},{"team":"📖 Above The Rules","player":"Autoprick","gp":4,"w":1,"wr":0.25,"dp":null,"dt":null,"why":"","score":3},{"team":"📖 Above The Rules","player":"BasicNerd","gp":5,"w":3,"wr":0.6,"dp":null,"dt":null,"why":"","score":11},{"team":"📖 Above The Rules","player":"Glorious","gp":3,"w":1,"wr":0.3333333333,"dp":null,"dt":null,"why":"","score":3},{"team":"📖 Above The Rules","player":"HONGA","gp":4,"w":2.666666667,"wr":0.6666666667,"dp":null,"dt":null,"why":"","score":9},{"team":"📖 Above The Rules","player":"jsm","gp":6,"w":4,"wr":0.6666666667,"dp":null,"dt":null,"why":"","score":21},{"team":"📖 Above The Rules","player":"Sachin151","gp":3,"w":2,"wr":0.6666666667,"dp":null,"dt":null,"why":"","score":6},{"team":"📖 Above The Rules","player":"SadNixon","gp":5,"w":2,"wr":0.4,"dp":-1,"dt":null,"why":"Game 2: Unfair influence","score":8},{"team":"📖 Above The Rules","player":"ShoeFly","gp":2,"w":1,"wr":0.5,"dp":null,"dt":null,"why":"","score":2},{"team":"📖 Above The Rules","player":"shxxx","gp":3,"w":2,"wr":0.6666666667,"dp":null,"dt":null,"why":"","score":6}],"roles":[{"key":"M","v":[8,12,11,6,12,10]},{"key":"P","v":[8,8,15,11,11,6]},{"key":"VT","v":[26,20,6,19,21,20]},{"key":"Mn","v":[0,0,1,0,2,0]},{"key":"Mg","v":[1,1,1,0,0,0]},{"key":"Mo","v":[11,11,10,13,5,9]},{"key":"A","v":[5,7,15,10,8,14]},{"key":"Res","v":[43,41,34,36,46,36]},{"key":"Spy","v":[16,18,25,23,13,23]}],"fantasy":[{"rank":"-","drafter":"-","team":"Optimal Fantasy","games":55,"pts":167,"ppg":3.036363636363636,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"RadiantCowbells","g":6,"pts":27},{"player":"Armthur","g":6,"pts":26},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"ProNub","g":5,"pts":12},{"player":"hannah8","g":5,"pts":13},{"player":"NoLifeKing","g":4,"pts":12},{"player":"Wednesday","g":4,"pts":10},{"player":"KingGus","g":5,"pts":10},{"player":"Sakl","g":4,"pts":11},{"player":"Thiercy","g":3,"pts":6},{"player":"Steamkeygiveaway","g":2,"pts":3}]},{"rank":"🥇","drafter":"Iconic","team":"2 Iconic 2 Fail","games":49,"pts":133,"ppg":2.714285714,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"FeelsRiddle","g":6,"pts":18},{"player":"Armthur","g":6,"pts":26},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"hermione","g":5,"pts":8},{"player":"hannah8","g":5,"pts":13},{"player":"NoLifeKing","g":4,"pts":12},{"player":"TheBlueDude7","g":5,"pts":7},{"player":"Severus","g":0,"pts":0},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"Thiercy","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"🥈","drafter":"saltypotato","team":"Potato","games":50,"pts":127,"ppg":2.54,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"RadiantCowbells","g":6,"pts":27},{"player":"jsm","g":6,"pts":21},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"BasicNerd","g":5,"pts":11},{"player":"kbizzle","g":3,"pts":3},{"player":"SadNixon","g":5,"pts":8},{"player":"Wednesday","g":4,"pts":10},{"player":"Nightsnake","g":2,"pts":-1},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"bystander","g":3,"pts":3},{"player":"ShoeFly","g":2,"pts":2}]},{"rank":"🥉","drafter":"Anji","team":"quack cocaine","games":53,"pts":123,"ppg":2.320754717,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"wanglebangle","g":6,"pts":14},{"player":"jsm","g":6,"pts":21},{"player":"Zee123","g":5,"pts":-2},{"player":"BasicNerd","g":5,"pts":11},{"player":"hannah8","g":5,"pts":13},{"player":"NoLifeKing","g":4,"pts":12},{"player":"GioIzHawt","g":4,"pts":10},{"player":"Saxjon","g":2,"pts":3},{"player":"KingGus","g":5,"pts":10},{"player":"Thiercy","g":3,"pts":6},{"player":"TrueParanormal","g":2,"pts":0}]},{"rank":"4","drafter":"kbizzle","team":"the Charlies","games":49,"pts":120,"ppg":2.448979592,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"imbapingu","g":6,"pts":20},{"player":"Armthur","g":6,"pts":26},{"player":"Gawaine","g":5,"pts":8},{"player":"BasicNerd","g":5,"pts":11},{"player":"shxxx","g":3,"pts":6},{"player":"OhBabyATripleOhhhhYeahhhh","g":3,"pts":0},{"player":"Ragdoll0100","g":4,"pts":10},{"player":"Wrath","g":3,"pts":0},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"Thiercy","g":3,"pts":6},{"player":"ShoeFly","g":2,"pts":2}]},{"rank":"5","drafter":"zee","team":"noobz","games":48,"pts":119,"ppg":2.479166667,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"imbapingu","g":6,"pts":20},{"player":"jsm","g":6,"pts":21},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"retributionist","g":4,"pts":7},{"player":"shxxx","g":3,"pts":6},{"player":"gimbap","g":3,"pts":3},{"player":"TheBlueDude7","g":5,"pts":7},{"player":"Sachin151","g":3,"pts":6},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"Abe","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"6","drafter":"Queen00","team":"Queen’s fantasy","games":47,"pts":118,"ppg":2.510638298,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"imbapingu","g":6,"pts":20},{"player":"sidewalkill","g":6,"pts":24},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"Spellblade","g":4,"pts":11},{"player":"kbizzle","g":3,"pts":3},{"player":"NoLifeKing","g":4,"pts":12},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"Nightsnake","g":2,"pts":-1},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"Thiercy","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"7","drafter":"orgasmicoolong","team":"Olong big schlongs","games":51,"pts":115,"ppg":2.254901961,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"FeelsRiddle","g":6,"pts":18},{"player":"jsm","g":6,"pts":21},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"Stromblessed","g":3,"pts":4},{"player":"benjamin172","g":4,"pts":4},{"player":"NoLifeKing","g":4,"pts":12},{"player":"TheBlueDude7","g":5,"pts":7},{"player":"kingsman","g":5,"pts":3},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"bystander","g":3,"pts":3},{"player":"TheHats","g":1,"pts":0}]},{"rank":"8","drafter":"glorious","team":"my 2026 avalon wrapped ✌","games":52,"pts":113,"ppg":2.173076923,"picks":[{"player":"devers","g":5,"pts":13},{"player":"RadiantCowbells","g":6,"pts":27},{"player":"jsm","g":6,"pts":21},{"player":"Zee123","g":5,"pts":-2},{"player":"BasicNerd","g":5,"pts":11},{"player":"hannah8","g":5,"pts":13},{"player":"SadNixon","g":5,"pts":8},{"player":"Glorious","g":3,"pts":3},{"player":"Saxjon","g":2,"pts":3},{"player":"KingGus","g":5,"pts":10},{"player":"bystander","g":3,"pts":3},{"player":"Steamkeygiveaway","g":2,"pts":3}]},{"rank":"9","drafter":"darkpsyduck","team":"last second winners","games":46,"pts":112,"ppg":2.434782609,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"RadiantCowbells","g":6,"pts":27},{"player":"Crouton","g":5,"pts":8},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"BasicNerd","g":5,"pts":11},{"player":"kbizzle","g":3,"pts":3},{"player":"OhBabyATripleOhhhhYeahhhh","g":3,"pts":0},{"player":"Wednesday","g":4,"pts":10},{"player":"Severus","g":0,"pts":0},{"player":"KingGus","g":5,"pts":10},{"player":"Abe","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"10","drafter":"Abe","team":"Abenezer Scrooge","games":53,"pts":109,"ppg":2.056603774,"picks":[{"player":"Mick78910","g":5,"pts":12},{"player":"wanglebangle","g":6,"pts":14},{"player":"sidewalkill","g":6,"pts":24},{"player":"Zee123","g":5,"pts":-2},{"player":"BasicNerd","g":5,"pts":11},{"player":"hannah8","g":5,"pts":13},{"player":"SadNixon","g":5,"pts":8},{"player":"Wednesday","g":4,"pts":10},{"player":"Saxjon","g":2,"pts":3},{"player":"KingGus","g":5,"pts":10},{"player":"Abe","g":3,"pts":6},{"player":"TrueParanormal","g":2,"pts":0}]},{"rank":"11","drafter":"imbapingu","team":"trash","games":51,"pts":108,"ppg":2.117647059,"picks":[{"player":"devers","g":5,"pts":13},{"player":"imbapingu","g":6,"pts":20},{"player":"Armthur","g":6,"pts":26},{"player":"muteevader18","g":5,"pts":12},{"player":"hermione","g":5,"pts":8},{"player":"nyed","g":2,"pts":0},{"player":"AlanWilder","g":5,"pts":7},{"player":"TheBlueDude7","g":5,"pts":7},{"player":"Severus","g":0,"pts":0},{"player":"HONGA","g":4,"pts":9},{"player":"MistyTheNail","g":5,"pts":6},{"player":"Devil74488","g":3,"pts":0}]},{"rank":"12","drafter":"retributionist","team":"autospy panda","games":50,"pts":107,"ppg":2.14,"picks":[{"player":"devers","g":5,"pts":13},{"player":"RadiantCowbells","g":6,"pts":27},{"player":"Armthur","g":6,"pts":26},{"player":"Zee123","g":5,"pts":-2},{"player":"retributionist","g":4,"pts":7},{"player":"kbizzle","g":3,"pts":3},{"player":"SadNixon","g":5,"pts":8},{"player":"GioIzHawt","g":4,"pts":10},{"player":"Sachin151","g":3,"pts":6},{"player":"Jaro","g":4,"pts":3},{"player":"Thiercy","g":3,"pts":6},{"player":"TrueParanormal","g":2,"pts":0}]},{"rank":"13","drafter":"ManuAvalon","team":"Underperformers","games":50,"pts":105,"ppg":2.1,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"imbapingu","g":6,"pts":20},{"player":"jsm","g":6,"pts":21},{"player":"Zee123","g":5,"pts":-2},{"player":"retributionist","g":4,"pts":7},{"player":"shxxx","g":3,"pts":6},{"player":"OhBabyATripleOhhhhYeahhhh","g":3,"pts":0},{"player":"TheBlueDude7","g":5,"pts":7},{"player":"Sachin151","g":3,"pts":6},{"player":"HONGA","g":4,"pts":9},{"player":"Thiercy","g":3,"pts":6},{"player":"TrueParanormal","g":2,"pts":0}]},{"rank":"14","drafter":"kingsman","team":"Celebrity Picks","games":54,"pts":105,"ppg":1.944444444,"picks":[{"player":"devers","g":5,"pts":13},{"player":"imbapingu","g":6,"pts":20},{"player":"sidewalkill","g":6,"pts":24},{"player":"Zee123","g":5,"pts":-2},{"player":"wolfbloodwitch","g":4,"pts":3},{"player":"hannah8","g":5,"pts":13},{"player":"NoLifeKing","g":4,"pts":12},{"player":"GioIzHawt","g":4,"pts":10},{"player":"kingsman","g":5,"pts":3},{"player":"Jaro","g":4,"pts":3},{"player":"MistyTheNail","g":5,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"15","drafter":"DestroyerofWorlds","team":"Duck is a spy","games":48,"pts":104,"ppg":2.166666667,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"Ref-Rain","g":6,"pts":15},{"player":"Armthur","g":6,"pts":26},{"player":"Zee123","g":5,"pts":-2},{"player":"Stromblessed","g":3,"pts":4},{"player":"hannah8","g":5,"pts":13},{"player":"SadNixon","g":5,"pts":8},{"player":"Ragdoll0100","g":4,"pts":10},{"player":"Nightsnake","g":2,"pts":-1},{"player":"SecretJeb","g":2,"pts":3},{"player":"bystander","g":3,"pts":3},{"player":"TheHats","g":1,"pts":0}]},{"rank":"16","drafter":"Ref-Rain","team":"Vaporeon Vtubers","games":51,"pts":101,"ppg":1.980392157,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"Ref-Rain","g":6,"pts":15},{"player":"jsm","g":6,"pts":21},{"player":"Autoprick","g":4,"pts":3},{"player":"retributionist","g":4,"pts":7},{"player":"hannah8","g":5,"pts":13},{"player":"gimbap","g":3,"pts":3},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"kingsman","g":5,"pts":3},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"bystander","g":3,"pts":3},{"player":"ShoeFly","g":2,"pts":2}]},{"rank":"17","drafter":"Crouton","team":"Crouton’s Crop","games":50,"pts":100,"ppg":2,"picks":[{"player":"devers","g":5,"pts":13},{"player":"RadiantCowbells","g":6,"pts":27},{"player":"jsm","g":6,"pts":21},{"player":"Autoprick","g":4,"pts":3},{"player":"wolfbloodwitch","g":4,"pts":3},{"player":"hannah8","g":5,"pts":13},{"player":"SadNixon","g":5,"pts":8},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"Wrath","g":3,"pts":0},{"player":"HONGA","g":4,"pts":9},{"player":"bystander","g":3,"pts":3},{"player":"TheHats","g":1,"pts":0}]},{"rank":"18","drafter":"BasicNerd","team":"Basic Nerd's Basic Nerd's Basic Nerds","games":48,"pts":98,"ppg":2.041666667,"picks":[{"player":"devers","g":5,"pts":13},{"player":"imbapingu","g":6,"pts":20},{"player":"jsm","g":6,"pts":21},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"BasicNerd","g":5,"pts":11},{"player":"kbizzle","g":3,"pts":3},{"player":"AlanWilder","g":5,"pts":7},{"player":"Glorious","g":3,"pts":3},{"player":"Nightsnake","g":2,"pts":-1},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"bystander","g":3,"pts":3},{"player":"TrueParanormal","g":2,"pts":0}]},{"rank":"19","drafter":"FeelsRiddle","team":"Sir, a second request has hit the team","games":52,"pts":98,"ppg":1.884615385,"picks":[{"player":"Iconic","g":5,"pts":10},{"player":"FeelsRiddle","g":6,"pts":18},{"player":"jsm","g":6,"pts":21},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"retributionist","g":4,"pts":7},{"player":"hannah8","g":5,"pts":13},{"player":"SadNixon","g":5,"pts":8},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"Wrath","g":3,"pts":0},{"player":"Jaro","g":4,"pts":3},{"player":"Abe","g":3,"pts":6},{"player":"TrueParanormal","g":2,"pts":0}]},{"rank":"20","drafter":"gimbap","team":"gimbap friends","games":53,"pts":98,"ppg":1.849056604,"picks":[{"player":"killer","g":5,"pts":11},{"player":"wanglebangle","g":6,"pts":14},{"player":"sidewalkill","g":6,"pts":24},{"player":"Zee123","g":5,"pts":-2},{"player":"BasicNerd","g":5,"pts":11},{"player":"SadNixon","g":5,"pts":8},{"player":"gimbap","g":3,"pts":3},{"player":"Wednesday","g":4,"pts":10},{"player":"kingsman","g":5,"pts":3},{"player":"KingGus","g":5,"pts":10},{"player":"Abe","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"21","drafter":"Delta","team":"Come play ARAM with me! i love manu","games":46,"pts":97,"ppg":2.108695652,"picks":[{"player":"devers","g":5,"pts":13},{"player":"FeelsRiddle","g":6,"pts":18},{"player":"Armthur","g":6,"pts":26},{"player":"Zee123","g":5,"pts":-2},{"player":"retributionist","g":4,"pts":7},{"player":"hannah8","g":5,"pts":13},{"player":"AlanWilder","g":5,"pts":7},{"player":"Glorious","g":3,"pts":3},{"player":"Severus","g":0,"pts":0},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"Thiercy","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"21","drafter":"SquirlinMerlin","team":"Gigantic Queener","games":46,"pts":97,"ppg":2.108695652,"picks":[{"player":"Queen00","g":6,"pts":5},{"player":"RadiantCowbells","g":6,"pts":27},{"player":"Armthur","g":6,"pts":26},{"player":"pat","g":3,"pts":7},{"player":"Spellblade","g":4,"pts":11},{"player":"nyed","g":2,"pts":0},{"player":"SquirlinMerlin","g":4,"pts":6},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"Wrath","g":3,"pts":0},{"player":"HONGA","g":4,"pts":9},{"player":"Abe","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"23","drafter":"AlanWilder","team":"Depeche Mode","games":50,"pts":97,"ppg":1.94,"picks":[{"player":"devers","g":5,"pts":13},{"player":"Maximovic96","g":6,"pts":12},{"player":"jsm","g":6,"pts":21},{"player":"Zee123","g":5,"pts":-2},{"player":"Spellblade","g":4,"pts":11},{"player":"hannah8","g":5,"pts":13},{"player":"NoLifeKing","g":4,"pts":12},{"player":"Ragdoll0100","g":4,"pts":10},{"player":"Nightsnake","g":2,"pts":-1},{"player":"Jaro","g":4,"pts":3},{"player":"bystander","g":3,"pts":3},{"player":"ShoeFly","g":2,"pts":2}]},{"rank":"24","drafter":"wanglebangle","team":"fine i'll pick a real team instead of all women","games":57,"pts":97,"ppg":1.701754386,"picks":[{"player":"devers","g":5,"pts":13},{"player":"wanglebangle","g":6,"pts":14},{"player":"jsm","g":6,"pts":21},{"player":"Zee123","g":5,"pts":-2},{"player":"BasicNerd","g":5,"pts":11},{"player":"benjamin172","g":4,"pts":4},{"player":"AlanWilder","g":5,"pts":7},{"player":"GioIzHawt","g":4,"pts":10},{"player":"kingsman","g":5,"pts":3},{"player":"KingGus","g":5,"pts":10},{"player":"MistyTheNail","g":5,"pts":6},{"player":"TrueParanormal","g":2,"pts":0}]},{"rank":"25","drafter":"Autoprick","team":"Autoprick’s All Stars","games":48,"pts":95,"ppg":1.979166667,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"imbapingu","g":6,"pts":20},{"player":"jsm","g":6,"pts":21},{"player":"Zee123","g":5,"pts":-2},{"player":"Stromblessed","g":3,"pts":4},{"player":"nyed","g":2,"pts":0},{"player":"AlanWilder","g":5,"pts":7},{"player":"Glorious","g":3,"pts":3},{"player":"Sachin151","g":3,"pts":6},{"player":"Jaro","g":4,"pts":3},{"player":"Thiercy","g":3,"pts":6},{"player":"ShoeFly","g":2,"pts":2}]},{"rank":"26","drafter":"jsm","team":"im a moderator","games":50,"pts":94,"ppg":1.88,"picks":[{"player":"devers","g":5,"pts":13},{"player":"wanglebangle","g":6,"pts":14},{"player":"jsm","g":6,"pts":21},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"BasicNerd","g":5,"pts":11},{"player":"nyed","g":2,"pts":0},{"player":"AlanWilder","g":5,"pts":7},{"player":"TheBlueDude7","g":5,"pts":7},{"player":"Wrath","g":3,"pts":0},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"bystander","g":3,"pts":3},{"player":"TrueParanormal","g":2,"pts":0}]},{"rank":"27","drafter":"Mick78910","team":"Mostly mods and percivals but i ran out of mods and percivals so i had to wing it for the last few rounds","games":52,"pts":94,"ppg":1.807692308,"picks":[{"player":"Mick78910","g":5,"pts":12},{"player":"Maximovic96","g":6,"pts":12},{"player":"jsm","g":6,"pts":21},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"BasicNerd","g":5,"pts":11},{"player":"ProNub","g":5,"pts":12},{"player":"SadNixon","g":5,"pts":8},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"Wrath","g":3,"pts":0},{"player":"Jaro","g":4,"pts":3},{"player":"bystander","g":3,"pts":3},{"player":"TheHats","g":1,"pts":0}]},{"rank":"28","drafter":"wolfbloodwitch","team":"Howlers","games":49,"pts":93,"ppg":1.897959184,"picks":[{"player":"devers","g":5,"pts":13},{"player":"Ref-Rain","g":6,"pts":15},{"player":"sidewalkill","g":6,"pts":24},{"player":"Zee123","g":5,"pts":-2},{"player":"wolfbloodwitch","g":4,"pts":3},{"player":"shxxx","g":3,"pts":6},{"player":"NoLifeKing","g":4,"pts":12},{"player":"Ragdoll0100","g":4,"pts":10},{"player":"kingsman","g":5,"pts":3},{"player":"MuscatGrapes","g":3,"pts":6},{"player":"Bystander","g":3,"pts":3},{"player":"TheHats","g":1,"pts":0}]},{"rank":"29","drafter":"Wednesday","team":"Plausible Deniability","games":53,"pts":92,"ppg":1.735849057,"picks":[{"player":"devers","g":5,"pts":13},{"player":"Maximovic96","g":6,"pts":12},{"player":"sidewalkill","g":6,"pts":24},{"player":"Zee123","g":5,"pts":-2},{"player":"Spellblade","g":4,"pts":11},{"player":"benjamin172","g":4,"pts":4},{"player":"SadNixon","g":5,"pts":8},{"player":"Wednesday","g":4,"pts":10},{"player":"SecretJeb","g":2,"pts":3},{"player":"Jaro","g":4,"pts":3},{"player":"MistyTheNail","g":5,"pts":6},{"player":"Devil74488","g":3,"pts":0}]},{"rank":"30","drafter":"hannah8","team":"Can’t Morg This","games":53,"pts":91,"ppg":1.716981132,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"imbapingu","g":6,"pts":20},{"player":"AveHunter","g":6,"pts":8},{"player":"Zee123","g":5,"pts":-2},{"player":"wolfbloodwitch","g":4,"pts":3},{"player":"hannah8","g":5,"pts":13},{"player":"NoLifeKing","g":4,"pts":12},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"kingsman","g":5,"pts":3},{"player":"Jaro","g":4,"pts":3},{"player":"Thiercy","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"31","drafter":"Jaro","team":"3:30am draft","games":51,"pts":88,"ppg":1.725490196,"picks":[{"player":"killer","g":5,"pts":11},{"player":"imbapingu","g":6,"pts":20},{"player":"AveHunter","g":6,"pts":8},{"player":"Zee123","g":5,"pts":-2},{"player":"Spellblade","g":4,"pts":11},{"player":"hannah8","g":5,"pts":13},{"player":"NoLifeKing","g":4,"pts":12},{"player":"Glorious","g":3,"pts":3},{"player":"kingsman","g":5,"pts":3},{"player":"Jaro","g":4,"pts":3},{"player":"Abe","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"32","drafter":"NachtKreatur","team":"My Cat's Name is Merlin","games":52,"pts":88,"ppg":1.692307692,"picks":[{"player":"Queen00","g":6,"pts":5},{"player":"imbapingu","g":6,"pts":20},{"player":"Armthur","g":6,"pts":26},{"player":"Zee123","g":5,"pts":-2},{"player":"hermione","g":5,"pts":8},{"player":"benjamin172","g":4,"pts":4},{"player":"SadNixon","g":5,"pts":8},{"player":"TheBlueDude7","g":5,"pts":7},{"player":"Saxjon","g":2,"pts":3},{"player":"Jaro","g":4,"pts":3},{"player":"Abe","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"33","drafter":"hermione","team":"ur mom","games":49,"pts":87,"ppg":1.775510204,"picks":[{"player":"Iconic","g":5,"pts":10},{"player":"imbapingu","g":6,"pts":20},{"player":"Armthur","g":6,"pts":26},{"player":"Zee123","g":5,"pts":-2},{"player":"hermione","g":5,"pts":8},{"player":"nyed","g":2,"pts":0},{"player":"NoLifeKing","g":4,"pts":12},{"player":"Glorious","g":3,"pts":3},{"player":"kingsman","g":5,"pts":3},{"player":"Jaro","g":4,"pts":3},{"player":"perryy","g":3,"pts":4},{"player":"TheHats","g":1,"pts":0}]},{"rank":"34","drafter":"Spellblade","team":"Spell's Witches","games":47,"pts":84,"ppg":1.787234043,"picks":[{"player":"devers","g":5,"pts":13},{"player":"imbapingu","g":6,"pts":20},{"player":"AveHunter","g":6,"pts":8},{"player":"orgasmicoolong","g":5,"pts":12},{"player":"Spellblade","g":4,"pts":11},{"player":"benjamin172","g":4,"pts":4},{"player":"AlanWilder","g":5,"pts":7},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"Severus","g":0,"pts":0},{"player":"Jaro","g":4,"pts":3},{"player":"Abe","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"35","drafter":"xanderhawk","team":"miHAWK","games":47,"pts":81,"ppg":1.723404255,"picks":[{"player":"devers","g":5,"pts":13},{"player":"FeelsRiddle","g":6,"pts":18},{"player":"jsm","g":6,"pts":21},{"player":"Zee123","g":5,"pts":-2},{"player":"hermione","g":5,"pts":8},{"player":"kbizzle","g":3,"pts":3},{"player":"SadNixon","g":5,"pts":8},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"Saxjon","g":2,"pts":3},{"player":"SecretJeb","g":2,"pts":3},{"player":"Thiercy","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"36","drafter":"ObeyMrWalrus","team":"Arctic Kingdom","games":48,"pts":79,"ppg":1.645833333,"picks":[{"player":"Iconic","g":5,"pts":10},{"player":"Maximovic96","g":6,"pts":12},{"player":"jsm","g":6,"pts":21},{"player":"Zee123","g":5,"pts":-2},{"player":"BasicNerd","g":5,"pts":11},{"player":"shxxx","g":3,"pts":6},{"player":"SquirlinMerlin","g":4,"pts":6},{"player":"Wrath","g":3,"pts":0},{"player":"Saxjon","g":2,"pts":3},{"player":"Jaro","g":4,"pts":3},{"player":"Abe","g":3,"pts":6},{"player":"Shaw","g":2,"pts":3}]},{"rank":"37","drafter":"420LlamaPerci","team":"Llama's Wager","games":50,"pts":75,"ppg":1.5,"picks":[{"player":"Queen00","g":6,"pts":5},{"player":"wanglebangle","g":6,"pts":14},{"player":"420LlamaPerci","g":5,"pts":3},{"player":"pat","g":3,"pts":7},{"player":"wolfbloodwitch","g":4,"pts":3},{"player":"hannah8","g":5,"pts":13},{"player":"SadNixon","g":5,"pts":8},{"player":"GioIzHawt","g":4,"pts":10},{"player":"Wrath","g":3,"pts":0},{"player":"Jaro","g":4,"pts":3},{"player":"Abe","g":3,"pts":6},{"player":"Steamkeygiveaway","g":2,"pts":3}]},{"rank":"38","drafter":"zee123","team":"Z's Underdogs","games":46,"pts":71,"ppg":1.543478261,"picks":[{"player":"killer","g":5,"pts":11},{"player":"wanglebangle","g":6,"pts":14},{"player":"420LlamaPerci","g":5,"pts":3},{"player":"Autoprick","g":4,"pts":3},{"player":"Stromblessed","g":3,"pts":4},{"player":"shxxx","g":3,"pts":6},{"player":"SquirlinMerlin","g":4,"pts":6},{"player":"Wednesday","g":4,"pts":10},{"player":"Nightsnake","g":2,"pts":-1},{"player":"HONGA","g":4,"pts":9},{"player":"Thiercy","g":3,"pts":6},{"player":"Devil74488","g":3,"pts":0}]},{"rank":"39","drafter":"SadNixon","team":"i love gimbap","games":55,"pts":68,"ppg":1.236363636,"picks":[{"player":"devers","g":5,"pts":13},{"player":"Maximovic96","g":6,"pts":12},{"player":"AveHunter","g":6,"pts":8},{"player":"Zee123","g":5,"pts":-2},{"player":"BasicNerd","g":5,"pts":11},{"player":"SadNixon","g":5,"pts":8},{"player":"gimbap","g":3,"pts":3},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"kingsman","g":5,"pts":3},{"player":"Jaro","g":4,"pts":3},{"player":"MistyTheNail","g":5,"pts":6},{"player":"Shaw","g":2,"pts":3}]},{"rank":"40","drafter":"No-one","team":"Rng","games":45,"pts":67,"ppg":1.488888889,"picks":[{"player":"Iconic","g":5,"pts":10},{"player":"Maximovic96","g":6,"pts":12},{"player":"420LlamaPerci","g":5,"pts":3},{"player":"Gawaine","g":5,"pts":8},{"player":"hermione","g":5,"pts":8},{"player":"kbizzle","g":3,"pts":3},{"player":"SquirlinMerlin","g":4,"pts":6},{"player":"Glorious","g":3,"pts":3},{"player":"Saxjon","g":2,"pts":3},{"player":"SecretJeb","g":2,"pts":3},{"player":"Thiercy","g":3,"pts":6},{"player":"ShoeFly","g":2,"pts":2}]},{"rank":"41","drafter":"sidewalkill","team":"side's husbands and wives","games":51,"pts":67,"ppg":1.31372549,"picks":[{"player":"Queen00","g":6,"pts":5},{"player":"wanglebangle","g":6,"pts":14},{"player":"Crouton","g":5,"pts":8},{"player":"Zee123","g":5,"pts":-2},{"player":"Stromblessed","g":3,"pts":4},{"player":"ProNub","g":5,"pts":12},{"player":"gimbap","g":3,"pts":3},{"player":"Wednesday","g":4,"pts":10},{"player":"Wrath","g":3,"pts":0},{"player":"KingGus","g":5,"pts":10},{"player":"bystander","g":3,"pts":3},{"player":"Devil74488","g":3,"pts":0}]},{"rank":"42","drafter":"feli1353 & OhBabyATripleOhhhhYeahhhh","team":"KUSCHELGRIFF 🦆","games":50,"pts":65,"ppg":1.3,"picks":[{"player":"Destroyerofworlds","g":6,"pts":25},{"player":"wanglebangle","g":6,"pts":14},{"player":"AveHunter","g":6,"pts":8},{"player":"Zee123","g":5,"pts":-2},{"player":"hermione","g":5,"pts":8},{"player":"nyed","g":2,"pts":0},{"player":"OhBabyATripleOhhhhYeahhhh","g":3,"pts":0},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"kingsman","g":5,"pts":3},{"player":"Jaro","g":4,"pts":3},{"player":"Abe","g":3,"pts":6},{"player":"TheHats","g":1,"pts":0}]},{"rank":"43","drafter":"Maria","team":"Qeen and animal companions","games":46,"pts":60,"ppg":1.304347826,"picks":[{"player":"Queen00","g":6,"pts":5},{"player":"imbapingu","g":6,"pts":20},{"player":"420LlamaPerci","g":5,"pts":3},{"player":"muteevader18","g":5,"pts":12},{"player":"wolfbloodwitch","g":4,"pts":3},{"player":"Glorious","g":3,"pts":3},{"player":"SquirlinMerlin","g":4,"pts":6},{"player":"ObeyMrWalrus","g":4,"pts":0},{"player":"Nightsnake","g":2,"pts":-1},{"player":"perryy","g":3,"pts":4},{"player":"carpetcat","g":2,"pts":3},{"player":"ShoeFly","g":2,"pts":2}]},{"rank":"🥄","drafter":"GioIzHawt","team":"swag","games":34,"pts":38,"ppg":1.117647059,"picks":[{"player":"Queen00","g":6,"pts":5},{"player":"TheHats","g":1,"pts":0},{"player":"ShoeFly","g":2,"pts":2},{"player":"Shaw","g":2,"pts":3},{"player":"Steamkeygiveaway","g":2,"pts":3},{"player":"TrueParanormal","g":2,"pts":0},{"player":"carpetcat","g":2,"pts":3},{"player":"Thiercy","g":3,"pts":6},{"player":"Abe","g":3,"pts":6},{"player":"perryy","g":3,"pts":4},{"player":"MistyTheNail","g":5,"pts":6},{"player":"Devil74488","g":3,"pts":0}]}],"types":[{"code":"A","pts":4,"name":"Anonymous"},{"code":"A+","pts":5,"name":"Anonymous+"},{"code":"B","pts":1.666666667,"name":"Bullet"},{"code":"B+","pts":2.333333333,"name":"Bullet+"},{"code":"C","pts":4,"name":"Custom"},{"code":"D","pts":3,"name":"Duo"},{"code":"D+","pts":4,"name":"Duo+"},{"code":"N","pts":2,"name":"Novice"},{"code":"R","pts":3,"name":"Regular"},{"code":"S","pts":5,"name":"Special"},{"code":"S+","pts":6,"name":"Special+"},{"code":"V","pts":4,"name":"Voice Chat"},{"code":"V+","pts":5,"name":"Voice Chat+"}],"schedule":{"1":1796410800,"2":1796421600,"3":1796432400,"4":1796443200,"5":1796479200,"6":1796486400,"7":1796493600,"8":1796500800,"9":1796511600,"10":1796518800,"11":1796569200,"12":1796576400,"13":1796583600,"14":1796590800,"15":1796601600,"16":1796608800,"17":1796652000,"18":1796662800,"19":1796673600,"20":1796684400,"21":1796742000,"22":1796752800,"23":1796763600,"24":1796774400,"25":1796832000,"26":1796842800,"27":1796853600,"28":1796864400,"29":1796925600,"30":1796936400,"31":1796947200,"32":1796958000,"33":1797004800,"34":1797015600,"35":1797026400,"36":1797037200,"37":1797048000,"38":1797094800,"39":1797102000,"40":1797109200,"41":1797116400,"42":1797127200,"43":1797134400,"44":1797177600,"45":1797184800,"46":1797192000,"47":1797199200,"48":1797206400,"49":1797206400},"pointsRemaining":0,"organisers":"","teamDed":[0,0,-2,0,0,0],"updated":1797209807956};
  setData(SEED, 'From the copy saved with this page.');
  syncTz();
  route();
  refresh();
  setInterval(refresh, 120000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
})();
