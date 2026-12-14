# Global-sheet features and checks: my own per-player stats from the game rows of #1-#13, compared with the
# ProAvalon Tourney Global Sheet, plus the sheet's own Hall of Fame, coaching, draft orders and team comparison.
# usage: python3 -I glob.py <workdir> <global.xlsx>   -> stats.json, verify.json
#   [--live N]: a tournament still being played, left out (the page adds it from its live data)
import json, re, sys, os, collections, warnings
import openpyxl
warnings.filterwarnings('ignore')
def tids(W, FMT):
    """every tournament with a parsed sheet: 6p as numbers from out/tN.json, 8p as 'eK' from out8/eK.json"""
    six = sorted(int(m.group(1)) for m in (re.match(r't(\d+)\.json$', f) for f in os.listdir(os.path.join(W, 'out'))) if m)
    eight = sorted((m.group(0)[:-5] for m in (re.match(r'e(\d+)\.json$', f) for f in os.listdir(os.path.join(W, 'out8'))) if m), key=lambda k: int(k[1:]))
    return (six if FMT in ('6', 'all') else []) + (eight if FMT in ('8', 'all') else [])
def opt(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
W, GX = sys.argv[1], sys.argv[2]
FMT = sys.argv[3] if len(sys.argv) > 3 and not sys.argv[3].startswith('--') else '6'   # 6, 8 or all
SUF = '' if FMT == '6' else '_' + FMT
LIVE = int(opt('--live', 0))
# every finished tournament: a parsed sheet and its odds history, not the one being played
IDS = [n for n in tids(W, FMT) if n != LIVE and os.path.exists(os.path.join(W, 'hist8', n + '.json') if isinstance(n, str) else os.path.join(W, 'hist', 't%d.json' % n))]
def mk(n): return 'E%s_name' % n[1:] if isinstance(n, str) else 'T%d_name' % n
def paths(n): return (os.path.join(W, 'out8', n + '.json'), os.path.join(W, 'hist8', n + '.json')) if isinstance(n, str) else (os.path.join(W, 'out', 't%d.json' % n), os.path.join(W, 'hist', 't%d.json' % n))
NM = json.load(open(os.path.join(W, 'names.json')))
NMI = {k: {a.lower(): g for a, g in v.items()} for k, v in NM['map'].items()}
def clean(p): return re.sub(r'\s*\((C|VC)\)\s*$', '', p.strip(), flags=re.I)
def resolve(n, p):
    c = clean(p); m = NM['map'].get(mk(n), {})
    if c in m: return m[c]
    return NMI.get(mk(n), {}).get(c.lower()) or c
ROLE8 = lambda r: 'VS' if re.match(r'(spy|minion)', r, re.I) else ROLE(r)
ROLE = lambda r: 'Merlin' if re.match(r'merl', r, re.I) else 'Percival' if re.match(r'perc', r, re.I) else 'Assassin' if re.match(r'ass', r, re.I) else 'Morgana' if re.match(r'morg', r, re.I) else 'VT'
TYPEG = {'R': 'Reg', 'S': 'Special', 'S+': 'Special', 'D': 'Duo', 'D+': 'Duo', 'V': 'VC', 'V+': 'VC', 'A': 'Anon', 'A+': 'Anon', 'B': 'Bullet', 'B+': 'Bullet'}

def blank(): return {'gp': 0, 'w': 0, 'pts': 0.0, 'res': 0, 'resW': 0, 'spy': 0, 'spyW': 0, 'roles': collections.defaultdict(lambda: [0, 0]), 'types': collections.Counter(), 'place': {}, 'titles': [], 'team': {}, 'ptsT': {}, 'gpT': {}, 'wT': {}, 'cg': 0, 'cw': 0, 'cpts': 0.0, 'cT': {}}
P = collections.defaultdict(blank)
mates = collections.defaultdict(lambda: [0, 0])   # (a, b) same side in a game: [games, wins]
opps = collections.defaultdict(lambda: [0, 0])    # (a, b) opposite sides: [games, a's wins]
teamsT = {}
for n in IDS:
    op, hp = paths(n)
    d = json.load(open(op)); h = json.load(open(hp))
    NT = len(d['teams']); RL = ROLE8 if NT == 8 else ROLE
    fin = h['hist'][-1]
    key = [(fin['pts'][t], fin['wins'][t]) for t in range(NT)]
    place = [1 + sum(1 for u in range(NT) if key[u] > key[t]) for t in range(NT)]
    slotcount = collections.defaultdict(collections.Counter)
    byg = collections.OrderedDict()
    for g in d['games']:
        if g['winner']: byg.setdefault(g['n'], []).append(g)
    for gn, parts in byg.items():
        # a bullet game counts once, its parts as fractions (as the global sheet counts it)
        per = collections.defaultdict(list)
        for g in parts:
            ws = 'spy' if g['winner'] == 'Spies' else 'res'
            side = []
            for t, s in enumerate(g['slots']):
                if not s['player'] or not g['sides'][t]: side.append([]); continue
                ps = [q for q in (resolve(n, x) for x in re.split(r'\s*/\s*', s['player']) if x) if not q.lower().startswith('tbd')]
                side.append(ps)
                for p in ps: per[p].append((g['sides'][t], g['sides'][t] == ws, RL(s['role'] or ''), s['pts'] or 0, t, g['type']))
                if s.get('coach'):
                    c = P[resolve(n, s['coach'])]; f = 1 / len(parts)
                    c['cg'] += f; c['cw'] += (g['sides'][t] == ws) * f; c['cpts'] += s['pts'] or 0; c['cT'][n] = c['cT'].get(n, 0) + f
            for a in range(NT):
                for b in range(NT):
                    if a == b or not side[a] or not side[b]: continue
                    same = g['sides'][a] == g['sides'][b]; wa = g['sides'][a] == ws
                    for pa in side[a]:
                        for pb in side[b]:
                            if pa == pb: continue
                            z = (mates if same else opps)[(pa, pb)]; z[0] += 1 / len(parts); z[1] += wa / len(parts)
        for p, L in per.items():
            k = len(L); x = P[p]; x['gp'] += 1; x['gpT'][n] = x['gpT'].get(n, 0) + 1; x['wT'][n] = x['wT'].get(n, 0) + sum(1 for q in L if q[1]) / k
            for sd, won, role, pts, t, ty in L:
                x['w'] += won / k; x['ptsT'][n] = x['ptsT'].get(n, 0) + pts; x[sd] += 1 / k; x[sd + 'W'] += won / k
                r = x['roles'][role]; r[0] += 1 / k; r[1] += won / k
                slotcount[p][t] += 1 / k
            x['types'][TYPEG.get(L[0][5], L[0][5])] += 1
    # personal score as the tournament sheet gives it (after personal deductions), where it has a personal scores tab
    for q in d['players']:
        if q.get('score') is not None:
            x = P.get(resolve(n, q['player']))
            if x and n in x['ptsT']: x['ptsT'][n] = q['score']
    for p, c in slotcount.items():
        t = c.most_common(1)[0][0]
        P[p]['place'][n] = place[t]; P[p]['team'][n] = d['teams'][t]['name']
        if place[t] == 1: P[p]['titles'].append(n)
    teamsT[n] = [{'name': d['teams'][t]['name'], 'color': d['teams'][t]['color'], 'place': place[t], 'pts': fin['pts'][t], 'wins': fin['wins'][t],
                  'roster': sorted([p for p, c in slotcount.items() if c.most_common(1)[0][0] == t], key=lambda p: -slotcount[p][t])} for t in range(NT)]

r2 = lambda v: round(v, 2) if v != int(v) else int(v)
players = []
for p, x in P.items():
    x['pts'] = sum(x['ptsT'].values())
    pl = list(x['place'].values())
    if not x['gp'] and not x['cg']: continue
    players.append({'coach': [r2(x['cg']), r2(x['cw']), r2(x['cpts'])], 'coachT': {str(k): r2(v) for k, v in x['cT'].items()}, 'name': p, 'gp': x['gp'], 'w': x['w'], 'pts': round(x['pts'], 2), 'res': x['res'], 'resW': x['resW'], 'spy': x['spy'], 'spyW': x['spyW'],
                    'roles': {k: v for k, v in x['roles'].items()}, 'types': dict(x['types']), 'played': len(pl), 'avgPlace': round(sum(pl) / len(pl), 3) if pl else None,
                    'places': [pl.count(i) for i in range(1, 9 if FMT != '6' else 7)], 'titles': sorted(x['titles'], key=lambda k: (isinstance(k, str), str(k).zfill(3))), 'byT': {str(k): [x['team'][k], v, round(x['ptsT'].get(k, 0), 2)] for k, v in sorted(x['place'].items(), key=lambda kv: (isinstance(kv[0], str), str(kv[0]).zfill(3)))}})
players.sort(key=lambda p: -p['gp'])
idx = {p['name']: i for i, p in enumerate(players)}
r2 = lambda v: round(v, 2) if v != int(v) else int(v)
pairs = {'mates': [[idx[a], idx[b], r2(v[0]), r2(v[1])] for (a, b), v in mates.items() if idx[a] < idx[b]], 'opps': [[idx[a], idx[b], r2(v[0]), r2(v[1])] for (a, b), v in opps.items() if idx[a] < idx[b]]}

# ---------- the global sheet ----------
wb = openpyxl.load_workbook(GX, data_only=True)
def rows(name): return list(wb[name].iter_rows(values_only=True))
# Hall of Fame (6p rows of the Front Page)
fp = rows('Front Page'); hof = {}
sec = '6'
for r in fp[3:23]:
    if re.match(r'8p Tourn', str(r[1] or '')): sec = '8'
    m = re.match(r'(\d+)\w\w Tourney', str(r[1] or ''))
    if m: hof[m.group(1) if sec == '6' else 'e' + m.group(1)] = {'team': r[2], 'mvp': r[5], 'darkHorse': r[6]}
# Sheet links: organisers and dates
sl = rows('Sheet Links'); links = {}
for i, r in enumerate(sl):
    for c in (1, 5):
        m = re.match(r'(\d+)\w\w (8p )?Tourney$', str(r[c] or ''))
        if m and i + 2 < len(sl):
            links[('e' if m.group(2) else '') + m.group(1)] = {'org': re.sub(r'^Organized by\s*', '', str(sl[i + 1][c] or '')), 'dates': str(sl[i + 2][c + 2] or '')}
# Coaching leaderboards (the sheet's own tables)
co = rows('Coaching'); coach = {'score': [], 'combined': [], 'games': []}
for r in co[3:40]:
    if r[7]: coach['score'].append([r[6], r[7], r[8], r[9]])
    if r[12]: coach['combined'].append([r[11], r[12], r[13], r[14]])
    if r[17]: coach['games'].append([r[16], r[17], r[18]])
# Draft orders, every T<k> column group the sheet has: [player, games, pick percentile]
dr = rows('Draft Orders'); draft = {}
for k in range(len(dr[0]) // 3 + 1):
    c = 3 * k; lst = []
    if c >= len(dr[0]) or str(dr[0][c] or '') != 'T%d' % (k + 1): continue
    if k + 1 == LIVE: continue
    for r in dr[1:]:
        if r[c] is None: continue
        lst.append([clean(str(r[c])), r[c + 1], round(r[c + 2], 4) if isinstance(r[c + 2], (int, float)) else None, bool(re.search(r'\((VC|C)\)', str(r[c])))])
    draft[str(k + 1)] = lst
# Team comparison 6p
tcmp = []
for tab, pre in (('Team Comparison 6p', ''), ('Team Comparison 8p', 'e')):
  if (pre == '' and FMT == '8') or (pre == 'e' and FMT == '6'): continue
  for r in rows(tab)[1:]:
    if r[0] and isinstance(r[1], (int, float)) and r[4]:
        tcmp.append({'team': r[0], 'score': r[1], 'wins': r[2], 'place': r[3], 'n': (pre + str(r[4])[1:]) if pre else int(str(r[4])[1:]), 'avgMax': round(r[5], 2), 'games': r[6], 'pctMax': round(r[7], 4), 'wr': round(r[8], 4)})
# Personal Stats 6p, for the checks
ps = rows('Personal Stats 8p' if FMT == '8' else 'Personal Stats Overall' if FMT == 'all' else 'Personal Stats 6p'); hdr = ps[1]; col = {h: i for i, h in enumerate(hdr) if h}
G = {}
for r in ps[2:]:
    if not r[0] or not r[1]: continue
    G[r[0]] = r
def gv(name, h, i=None):
    r = G[name]; return r[col[h] if i is None else i]
checks = []
fields = [('gp', 'Games Played', 1), ('w', 'Games Won', 2), ('pts', 'Personal Score', 3), ('res', 'Res Games', 26), ('resW', 'Res Wins', 27), ('spy', 'Spy Games', 28), ('spyW', 'Spy Wins', 29)]
roles = [('VT', 30, 31), ('Percival', 33, 34), ('Merlin', 36, 37), ('Assassin', 39, 40), ('Morgana', 42, 43)]
PLAYED = 57
if FMT == '8': roles = [('VT', 30, 31), ('Percival', 33, 34), ('Merlin', 36, 37), ('VS', 39, 40), ('Assassin', 42, 43), ('Morgana', 45, 46)]; PLAYED = 62
if FMT == 'all':
    hix = {h: i for i, h in enumerate(hdr) if h}
    roles = [(k, hix[g], hix[g] + 1) for k, g in (('VT', 'VT Games'), ('Percival', 'Percy Games'), ('Merlin', 'Merlin Games'), ('Assassin', 'Assassin Games'), ('Morgana', 'Morgana Games')) if g in hix]
    PLAYED = hix.get('Played', 57)
mine = {p['name']: p for p in players}
gl = {k.lower(): k for k in G}
summary = collections.Counter(); diffs = []
for p in players:
    g = G.get(p['name']) or (G.get(gl.get(p['name'].lower())) if gl.get(p['name'].lower()) else None)
    if g is None: diffs.append({'player': p['name'], 'what': 'not in the global sheet', 'mine': p['gp']}); summary['missing'] += 1; continue
    bad = []
    for f, h, i in fields:
        if abs((p[f] or 0) - (g[i] or 0)) > 0.02: bad.append([h, p[f], g[i]])
    for rname, gi, wi in roles:
        m = p['roles'].get(rname, [0, 0])
        if abs(m[0] - (g[gi] or 0)) > .02 or abs(m[1] - (g[wi] or 0)) > .02: bad.append([rname + ' games/wins', m, [g[gi], g[wi]]])
    if g[PLAYED] and p['played'] != g[PLAYED]: bad.append(['Tourneys played', p['played'], g[PLAYED]])
    cg_, cw_, cp_ = g[8] or 0, g[9] or 0, g[10] or 0
    if abs(p['coach'][0] - cg_) > .02 or abs(p['coach'][1] - cw_) > .02 or abs(p['coach'][2] - cp_) > .02: bad.append(['Coach games/wins/points', p['coach'], [cg_, cw_, cp_]])
    if bad: diffs.append({'player': p['name'], 'diffs': bad}); summary['differ'] += 1
    else: summary['match'] += 1
extra = [k for k in G if k not in mine and k.lower() not in {m.lower() for m in mine}]
json.dump({'players': players, 'pairs': pairs, 'teams': teamsT, 'hof': hof, 'links': links, 'coach': coach, 'draft': draft, 'teamCmp': tcmp},
          open(os.path.join(W, 'stats%s.json' % SUF), 'w'), ensure_ascii=False, separators=(',', ':'))
byT = {}
for n in IDS:
    hn = ('8p T%s' % n[1:]) if isinstance(n, str) else 'T%d' % n
    if hn + ' GP' not in hdr: continue
    cg, cw, cp = hdr.index(hn + ' GP'), hdr.index(hn + ' W'), hdr.index(hn + ' Points')
    res = {'players': 0, 'gp': [], 'w': [], 'pts': []}
    for p in players:
        x = P[p['name']]
        if n not in x['place']: continue
        g = G.get(p['name'])
        mgp = sum(1 for _ in [0]) if False else None
        res['players'] += 1
        if g is None: continue
        mine_gp, mine_w = x['gpT'].get(n, 0), x['wT'].get(n, 0)
        if abs(mine_gp - (g[cg] or 0)) > .02: res['gp'].append([p['name'], mine_gp, g[cg]])
        if abs(mine_w - (g[cw] or 0)) > .02: res['w'].append([p['name'], round(mine_w, 2), g[cw]])
        if abs(x['ptsT'].get(n, 0) - (g[cp] or 0)) > .02: res['pts'].append([p['name'], x['ptsT'].get(n, 0), g[cp]])
    byT[n] = res
# champions and team totals against the Hall of Fame and the Team Comparison tab
champ, teamck = [], []
for n in IDS:
    w = [t for t in teamsT[n] if t['place'] == 1]
    hf = hof.get(str(n), {}).get('team')
    champ.append([n, w[0]['name'] if w else None, hf, bool(w) and hf is not None and w[0]['name'].strip() == str(hf).strip()])
    for t in teamsT[n]:
        m = [c for c in tcmp if c['n'] == n and c['team'].strip() == t['name'].strip()]
        if not m: teamck.append([n, t['name'], t['pts'], None, 'not found']); continue
        if abs(m[0]['score'] - t['pts']) > .02 or abs((m[0]['wins'] or 0) - t['wins']) > .02 or m[0]['place'] != t['place']:
            teamck.append([n, t['name'], [t['pts'], t['wins'], t['place']], [m[0]['score'], m[0]['wins'], m[0]['place']]])
json.dump({'champions': champ, 'teams': teamck, 'byT': byT, 'summary': summary, 'onlyInSheet': extra, 'diffs': diffs}, open(os.path.join(W, 'verify%s.json' % SUF), 'w'), ensure_ascii=False, indent=1)
print(summary, len(extra), 'only in sheet')
