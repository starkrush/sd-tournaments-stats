/* Reads the tournament workbook into one plain object for the page. Shared by the page (SheetJS from cdnjs) and the scheduled runs (SheetJS from npm). */
function parseTournament(XLSX, wb) {
  function rows(name) {
    var ws = wb.Sheets[name];
    if (!ws || !ws['!ref']) return [];
    var rg = XLSX.utils.decode_range(ws['!ref']); rg.s.r = 0; rg.s.c = 0;
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true, range: rg });
  }
  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : (str(v) !== '' && isFinite(+v) ? +v : null); }
  function lab(v) { var s = typeof v === 'number' ? String(Math.round(v)) : str(v); return /^\d+[A-C]?$/.test(s) ? s : ''; }
  function gnum(l) { return parseInt(l, 10); }
  var out = { teams: [], games: [], players: [], roles: [], fantasy: [], types: [], schedule: {}, pointsRemaining: null, organisers: '' };

  /* Short scoreboard: team totals (rows with a name, points and wins) and the roster with games played. */
  var ss = rows('Short Scoreboard + Player List');
  ss.forEach(function (r) {
    var b = str(r[1]), c = num(r[2]), d = num(r[3]);
    if (out.teams.length < 6 && b && b !== 'TEAMS' && c !== null && d !== null) out.teams.push({ name: b, pts: c, wins: Math.round(d * 1000) / 1000, roster: [] });
    for (var i = 0; i < r.length; i++) if (/^Points Remaining$/i.test(str(r[i])) && num(r[i + 1]) !== null) out.pointsRemaining = num(r[i + 1]);
  });
  var rosterHead = -1;
  for (var i = 0; i < ss.length; i++) { if (str(ss[i][9]) === out.teams[0].name) { rosterHead = i; break; } }
  if (rosterHead >= 0) {
    for (var k = rosterHead + 1; k < ss.length; k++) {
      var r = ss[k], any = false;
      for (var t = 0; t < 6; t++) {
        var p = str(r[9 + 2 * t]), g = num(r[10 + 2 * t]);
        if (p && g !== null) { out.teams[t].roster.push({ player: p, gp: g }); any = true; }
      }
      if (!any) break;
    }
  }
  /* Role counts per team (the "Game totals" block). */
  var gt = -1;
  for (i = 0; i < ss.length; i++) if (str(ss[i][32]) === 'Game totals') { gt = i; break; }
  if (gt >= 0) for (k = gt + 2; k < ss.length; k++) {
    var key = str(ss[k][31]); if (!key) break;
    var vals = []; for (t = 0; t < 6; t++) vals.push(num(ss[k][32 + t]));
    out.roles.push({ key: key, v: vals });
  }

  /* Schedule: start time of each game number, as Unix seconds. */
  /* Day is a date and Time (PST) a time of day, both in Pacific standard time (UTC-8). */
  var day = null;
  rows('Games Schedule').forEach(function (r) {
    var d = num(r[1]), n = num(r[2]), tm = num(r[4]);
    if (d !== null && d > 40000) day = Math.floor(d);
    if (day !== null && n !== null && tm !== null && tm < 1) out.schedule[Math.round(n)] = Math.round((day + tm - 25569) * 86400 + 8 * 3600);
  });

  /* Main scoreboard: every game with each team's player, role and points, and the winner. */
  rows('Main Scoreboard').forEach(function (r) {
    var l = lab(r[2]); if (!l) return;
    var slots = [];
    for (var t = 0; t < 6; t++) slots.push({ player: str(r[6 + 3 * t]), role: str(r[7 + 3 * t]), pts: num(r[8 + 3 * t]) });
    var w = str(r[24]);
    out.games.push({ label: l, n: gnum(l), type: str(r[3]), at: out.schedule[gnum(l)] || null, slots: slots, winner: w === 'Resistance' || w === 'Spies' ? w : '' });
  });

  /* Team deductions: the "Deductions" row under the main scoreboard, entered by hand. */
  out.teamDed = [0, 0, 0, 0, 0, 0];
  rows('Main Scoreboard').forEach(function (r) {
    if (str(r[7]) === 'Deductions') for (var t = 0; t < 6; t++) out.teamDed[t] = num(r[8 + 3 * t]) || 0;
  });

  /* Personal scores by team. */
  rows('Personal Scores + Stats').forEach(function (r) {
    var tm = str(r[1]), pl = str(r[2]), gp = num(r[3]);
    if (!tm || !pl || gp === null || tm === 'Team') return;
    out.players.push({ team: tm, player: pl, gp: gp, w: num(r[4]) || 0, wr: num(r[5]) || 0, dp: num(r[6]), dt: num(r[7]), why: str(r[8]), score: num(r[9]) || 0 });
  });

  /* Fantasy league: rank, drafter, team name and picks. The Discord ids are left out. */
  /* The sheet repeats the list unranked further down: only the first, ranked list is read. */
  var fz = rows('Fantasy'), head = null, seen = {};
  fz.forEach(function (r) {
    if (str(r[3]) === 'Drafter') { if (!head) head = r; return; }
    if (!head || !str(r[4])) return;
    var fk = str(r[3]) + '|' + str(r[4]);
    if (seen[fk] || !str(r[0])) return;
    seen[fk] = 1;
    var picks = [];
    for (var c = 9; c + 2 < r.length; c += 3) {
      var hp = str(head[c]); if (hp !== 'Player') break;
      if (str(r[c])) picks.push({ player: str(r[c]), g: num(r[c + 1]), pts: num(r[c + 2]) });
    }
    out.fantasy.push({ rank: str(r[0]), drafter: str(r[3]), team: str(r[4]), games: num(r[6]), pts: num(r[7]), ppg: num(r[8]), picks: picks });
  });

  rows('Lookups').forEach(function (r) { if (str(r[0]) && num(r[1]) !== null) out.types.push({ code: str(r[0]), pts: num(r[1]), name: str(r[2]) }); });
  return out;
}
if (typeof module !== 'undefined') module.exports = parseTournament;
