# Secret Hitler archive, step 1: reads the SH global sheet (and each tournament's own sheet for per-game points)
# into archive/data/sh/. All sheets are link-viewable; read through htmlview pages (sh_sheet.py), no login.
#   games.json   every game row of the global "Game Results & Roles" tab: tournament, game id (58.3 = part 3 of a
#                split game), mode code, val (that part's share of a game), winner L/F, 7 slots [name, role, coach],
#                names already the players' current names; "bonus": true for bonus games (mode BD), which the sheet's
#                own stats leave out; plus "pts" (points a win is worth) and "method" where the tournament sheet has them.
#   sheet.json   the global "Personal Stats" tab per player (what sh_build.py checks its numbers against),
#                the old -> current name map, and every tournament's teams (name, points, place, roster with C/VC).
# usage: python3 -I archive/build/sh_norm.py [--cache DIR]   (--cache keeps the downloaded grids and reuses them)
import json, os, re, sys
from fractions import Fraction as Fr
B = os.path.dirname(os.path.abspath(__file__)); A = os.path.dirname(B); OUT = os.path.join(A, 'data', 'sh')
sys.path.insert(0, B); import sh_sheet
GLOBAL = '1au5YS0hmneOv8kEA75VOxgcPIUya2EB19hWXl7oII-A'
EXTRA = {2: '1Nel92r8_qcJGvce3KMPwACti_lKD9ceJmrhNJkmOIXk'}  # SH #2 is not on the Game Links tab (from the owner)
CACHE = sys.argv[sys.argv.index('--cache') + 1] if '--cache' in sys.argv else None
S = lambda c: (c if isinstance(c, str) else c['t']).strip()

def cached(key, fn):
    if CACHE:
        f = os.path.join(CACHE, re.sub(r'[^\w.-]+', '_', key) + '.json')
        if os.path.exists(f): return json.load(open(f))
    v = fn()
    if CACHE: os.makedirs(CACHE, exist_ok=True); json.dump(v, open(f, 'w'), ensure_ascii=False)
    return v

def tabs(sid):
    return cached(sid + '_tabs', lambda: sh_sheet.tabs(sid))
def grid(sid, name):
    gid = dict(tabs(sid))[name]
    return cached(sid + '_' + name, lambda: sh_sheet.grid(sid, gid))
def frac(s):
    s = (s or '').strip().replace('%', '')
    if not s: return Fr(0)
    try: return sum((Fr(p) for p in s.split()), Fr(0))
    except (ValueError, ZeroDivisionError): return Fr(0)
def num(f): f = Fr(f); return int(f) if f.denominator == 1 else round(float(f), 4)
def tno(s):
    m = re.match(r'\s*(\d+)', s or ''); return int(m.group(1)) if m else None

# ---- Personal Stats (all columns, through the CSV endpoint) -> players, name map, per-tournament teams
P = cached(GLOBAL + '_personal_csv', lambda: sh_sheet.csv_tab(GLOBAL, 'Personal Stats'))
H = [h.replace('\n', ' ').strip() for h in P[0]]
def col(label, start=0):
    for j in range(start, len(H)):
        if H[j] == label or H[j].endswith(' ' + label): return j
    raise KeyError(label)
cur, old = {}, {}
for r in P[1:]:
    if r[0].strip():
        cur[r[0].strip().lower()] = r[0].strip()
        if r[1].strip() and r[1].strip().lower() != r[0].strip().lower(): old[r[1].strip().lower()] = r[0].strip()
def canon(n):
    k = (n or '').strip().lower(); return cur.get(k) or old.get(k)
tcols = [(tno(h), j) for j, h in enumerate(H) if re.match(r'\d+\w\w Tourney Team$', h)]
CATS = ['Reg', 'Special', 'Elo', 'Silent', 'VC', 'Custom', 'Speed', 'Duo', 'AvaSH', 'Anon', 'Emotes']
players = {}
for r in P[1:]:
    n = r[0].strip()
    if not n: continue
    v = lambda lab, st=0: num(frac(r[col(lab, st)]))
    rl = col('L GP')
    p = {'gp': v('Games Played'), 'gw': v('Games Won'), 'score': v('Personal Score'),
         'coach': {'gp': v('Games Coached'), 'gw': v('Coach GW'), 'score': v('Coach Score')},
         'L': [v('L GP'), v('L GW')], 'F': [v('F GP'), v('F GW')], 'H': [v('H GP'), v('H GW')],
         'cats': {c: [v(c + ' GP'), v(c + ' GW')] for c in CATS},
         'places': [v('%s Place' % x) for x in ('1st', '2nd', '3rd', '4th', '5th', '6th', '7th')], 'byT': {}}
    if r[1].strip() and r[1].strip().lower() != n.lower(): p['old'] = [r[1].strip()]
    for t, j in tcols:
        if r[j].strip(): p['byT'][str(t)] = {'team': r[j].strip(), 'gp': num(frac(r[j + 1])), 'gw': num(frac(r[j + 2])), 'score': num(frac(r[j + 3]))}
    players[n] = p
team_of = {(int(t), n): b['team'] for n, p in players.items() for t, b in p['byT'].items()}

# ---- Teams tab: per tournament the 7 team names, rosters (C / VC) and final points in standings order
teams = {}
T = grid(GLOBAL, 'Teams'); t = None
for i, r in enumerate(T):
    c = [S(x) for x in r] + [''] * 15
    if re.search(r'SH Tourn', c[2]): t = tno(c[2]); teams[t] = {'title': c[2], 'teams': [{'name': x, 'roster': []} for x in c[3:10]], 'standing': []}
    if t is None: continue
    if c[12] and re.fullmatch(r'-?\d+(\.\d+)?', c[13]): teams[t]['standing'].append((c[12], float(c[13])))
    if not re.search(r'SH Tourn', c[2]):
        for k in range(7):
            x = c[3 + k]
            if x and k < len(teams[t]['teams']):
                m = re.match(r'(.*?)\s*\((VC|C)\)\s*$', x)
                teams[t]['teams'][k]['roster'].append({'raw': m.group(1) if m else x, 'cap': m.group(2) if m else ''})
def key(s): return re.sub(r'[^\w]', '', s.lower())
for t, d in teams.items():
    pos = {key(n): (i, p) for i, (n, p) in enumerate(d['standing'])}
    for tm in d['teams']:
        i, p = pos.get(key(tm['name']), (None, None))
        tm['pts'] = num(Fr(p).limit_denominator(1000)) if p is not None else None
        # the tab lists the standings in final order (ties already broken), except that teams level on points
        # at the top are joint winners (SH #1: KING Gabrio and Team Canada, as the Global tab's hall of fame has it)
        top = d['standing'][0][1] if d['standing'] else None
        tm['place'] = (1 if p == top else i + 1) if i is not None else None
        for x in tm['roster']: x['name'] = canon(x['raw'])
    del d['standing']

# ---- Game Results & Roles: every game
G = grid(GLOBAL, 'Game Results & Roles'); games = []; t = None
hdr = next(i for i, r in enumerate(G) if [S(x) for x in r][:3] == ['Tourney', 'Game', 'Mode'])
for r in G[hdr + 1:]:
    c = [S(x) for x in r] + [''] * 20
    if c[0]: t = tno(c[0]) or t
    if not c[2] or not c[5]: continue
    names = c[5:12]; coaches = c[12:19]
    slots = []
    for k, n in enumerate(names):
        cn = canon(n)
        if not cn: raise SystemExit('unknown player %r in SH #%s game %s' % (n, t, c[1]))
        slots.append([cn, 'L' if k < 4 else 'F' if k < 6 else 'H', canon(coaches[k]) or coaches[k] or ''])
    games.append({'t': t, 'g': c[1], 'mode': c[2], 'win': c[3], 'slots': slots})
split = {}
for x in games:
    if re.fullmatch(r'\d+\.\d+', x['g']): split[(x['t'], x['g'].split('.')[0])] = split.get((x['t'], x['g'].split('.')[0]), 0) + 1
for x in games:
    x['val'] = num(Fr(1, split[(x['t'], x['g'].split('.')[0])])) if re.fullmatch(r'\d+\.\d+', x['g']) else 1
    if x['mode'] == 'BD': x['bonus'] = True
    for s in x['slots']:
        if (x['t'], s[0]) not in team_of and not x.get('bonus'): raise SystemExit('no team for %s in SH #%s' % (s[0], x['t']))

# ---- tournament sheets: ids from the Game Links tab, and per-game points where a tab has a "Points" column
ids = dict(EXTRA)
L = grid(GLOBAL, 'Game Links')
heads = {}
for r in L:
    for j, x in enumerate(r):
        if re.search(r'\d+\w\w SH Tournament', S(x)): heads[j] = tno(S(x))
        if isinstance(x, dict):
            m = re.search(r'spreadsheets/d/([\w-]{20,})', x['t'])
            if m:
                k = max((h for h in heads if h <= j), default=None)
                if k is not None: ids.setdefault(heads[k], m.group(1))
def part_id(s):
    m = re.fullmatch(r'game\s*(\d+)\s*([a-d])?', s, re.I)
    return (m.group(1) + ('.%d' % ('abcd'.index(m.group(2).lower()) + 1) if m.group(2) else '')) if m else None
pts = {}
for t, sid in sorted(ids.items()):
    tl = [n for n, _ in tabs(sid)]
    want = [n for n in tl if n == 'Importer'] or [n for n in tl if n.startswith('Schedule + Games')]
    if not want: continue
    g = grid(sid, want[0]); pc = mc = None; last = None; got = {}
    for r in g:
        c = [S(x) for x in r]
        if pc is None:
            if 'Points' in c: pc = c.index('Points'); mc = next((j for j, x in enumerate(c) if x in ('Win Method', 'Method')), None)
            continue
        ids_ = [part_id(x) for x in c if part_id(x)]
        if not ids_: continue
        gid = next((i for i in ids_ if '.' in i), ids_[0])
        p = c[pc] if pc < len(c) else ''
        if re.fullmatch(r'[\d /.]+', p) and frac(p) > 0:
            got[gid] = {'pts': num(frac(p))}
            if mc is not None and mc < len(c) and c[mc]: got[gid]['method'] = c[mc]
    if got: pts[t] = got
for x in games:
    p = pts.get(x['t'], {}).get(x['g'])
    if p: x.update(p)
os.makedirs(OUT, exist_ok=True)
json.dump(games, open(os.path.join(OUT, 'games.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump({'players': players, 'old': old, 'teams': {str(k): v for k, v in sorted(teams.items())}, 'sheets': {str(k): v for k, v in sorted(ids.items())}},
          open(os.path.join(OUT, 'sheet.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('SH: %d game rows, %d players, %d tournaments, per-game points for %s' % (len(games), len(players), len(teams), sorted(pts)))
