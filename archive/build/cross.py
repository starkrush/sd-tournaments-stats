# Cross-tournament numbers from the normalized sheets (out/tN.json) and the rebuilt odds (hist/tN.json).
# usage: python3 -I cross.py <workdir> [6|8|all] [--cur N] [--live N] > cross.json
#   --cur: the live page's tournament (its name map goes out as namesCur); --live: a tournament still being played,
#   listed but left out of champions, near misses, players and the aggregates (the page adds it from its live data)
import json, re, sys, os, collections
def tids(W, FMT):
    """every tournament with a parsed sheet: 6p as numbers from out/tN.json, 8p as 'eK' from out8/eK.json"""
    six = sorted(int(m.group(1)) for m in (re.match(r't(\d+)\.json$', f) for f in os.listdir(os.path.join(W, 'out'))) if m)
    eight = sorted((m.group(0)[:-5] for m in (re.match(r'e(\d+)\.json$', f) for f in os.listdir(os.path.join(W, 'out8'))) if m), key=lambda k: int(k[1:]))
    return (six if FMT in ('6', 'all') else []) + (eight if FMT in ('8', 'all') else [])
def opt(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
W = sys.argv[1]
FMT = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else '6'   # 6, 8 or all
CUR = int(opt('--cur', 0)); LIVE = int(opt('--live', 0))
T = {}
for n in tids(W, FMT):
    op, hp = (os.path.join(W, 'out8', n + '.json'), os.path.join(W, 'hist8', n + '.json')) if isinstance(n, str) else (os.path.join(W, 'out', 't%d.json' % n), os.path.join(W, 'hist', 't%d.json' % n))
    d = json.load(open(op))
    d['h'] = json.load(open(hp)) if os.path.exists(hp) and n != LIVE else None
    T[n] = d
def mk(n): return 'E%s_name' % n[1:] if isinstance(n, str) else 'T%d_name' % n
def NTn(n): return len(T[n]['teams'])

def clean(p):
    p = re.sub(r'\s*\((C|VC)\)\s*$', '', p.strip(), flags=re.I)
    return p
NM = json.load(open(os.path.join(W, 'names.json')))
NMI = {k: {a.lower(): g for a, g in v.items()} for k, v in NM['map'].items()}
UNMATCHED = collections.Counter()
def resolve(n, p):
    c = clean(p); m = NM['map'].get(mk(n), {})
    if c in m: return m[c], True
    g = NMI.get(mk(n), {}).get(c.lower())
    if g: return g, True
    UNMATCHED[(n, c)] += 1
    return c, False
def key(p): return clean(p).lower()

champs, near = [], []
for n, d in T.items():
    h = d['h']
    if not h: continue
    w = h['winner']; hist = h['hist']
    p = [x['p1'][w] for x in hist]
    # before the last game is played (the last snapshot is the final result)
    pre = p[:-1]
    lo = min(range(len(pre)), key=lambda i: pre[i])
    lo_after1 = min(range(1, len(pre)), key=lambda i: pre[i]) if len(pre) > 1 else lo
    # the game after which the winner led the odds for good
    fav = None
    for i in range(len(hist) - 1, -1, -1):
        if max(range(NTn(n)), key=lambda t: hist[i]['p1'][t]) != w: fav = i + 1; break
    else: fav = 0
    # lowest points rank the winner held after any game
    ranks = []
    for x in hist[1:]:
        ranks.append(1 + sum(1 for t in range(NTn(n)) if x['pts'][t] > x['pts'][w] or (x['pts'][t] == x['pts'][w] and x['wins'][t] > x['wins'][w])))
    fin = hist[-1]['pts']
    srt = sorted(fin, reverse=True)
    G = len(hist) - 1
    champs.append({'n': n, 'np': NTn(n), 'team': d['teams'][w]['name'], 'color': d['teams'][w]['color'], 'idx': w, 'games': G,
                   'p1': p, 'low': {'k': lo, 'g': hist[lo]['g'], 'p': pre[lo]}, 'lowAfterStart': {'k': lo_after1, 'g': hist[lo_after1]['g'], 'p': pre[lo_after1]},
                   'favFrom': {'k': fav, 'g': hist[fav]['g'] if fav < len(hist) else None, 'frac': round(fav / G, 3)},
                   'worstRank': max(ranks) if ranks else None, 'pts': fin[w], 'margin': round(fin[w] - srt[1], 3),
                   'tiebreak': srt[0] == srt[1]})
    # teams that were very likely to win and did not
    for t in range(NTn(n)):
        if t == w: continue
        pk = max(range(len(hist) - 1), key=lambda i: hist[i]['p1'][t])
        near.append({'n': n, 'team': d['teams'][t]['name'], 'color': d['teams'][t]['color'], 'p': hist[pk]['p1'][t], 'k': pk, 'g': hist[pk]['g'], 'games': G})
near.sort(key=lambda x: -x['p'])

# per tournament summary
summ = []
for n, d in T.items():
    gs = [g for g in d['games'] if g['winner']]
    nums = sorted({g['n'] for g in gs})
    spy = sum(1 for g in gs if g['winner'] == 'Spies')
    sc = d['h']['scoring'] if d['h'] else None
    summ.append({'n': n, 'np': NTn(n), 'title': d['title'], 'games': len(nums), 'rows': len(gs), 'spyWins': spy, 'spyRate': round(spy / len(gs), 3) if gs else None,
                 'teams': [{'name': t['name'], 'color': t['color'], 'final': t['final']} for t in d['teams']],
                 'winner': d['h']['winner'] if d['h'] else None, 'symmetric': d['h']['symmetric'] if d['h'] else None, 'scoring': sc,
                 'deductions': d['h']['deductions'] if d['h'] else None, 'complete': bool(d['h']),
                 'players': len(d['players']), 'fantasy': len(d['fantasy'])})

# players across tournaments (from the game rows; duo games split on '/')
P = collections.defaultdict(lambda: {'name': None, 'gp': 0, 'w': 0, 'res': 0, 'resW': 0, 'spy': 0, 'spyW': 0, 'pts': 0.0, 'tourn': set(), 'titles': set(), 'names': collections.Counter()})
for n, d in T.items():
    if n == LIVE: continue  # the page adds the tournament in progress from its live data
    win = d['h']['winner'] if d['h'] else None
    for g in d['games']:
        if not g['winner']: continue
        ws = 'spy' if g['winner'] == 'Spies' else 'res'
        for t, s in enumerate(g['slots']):
            if not s['player'] or not g['sides'][t]: continue
            ps = [x for x in re.split(r'\s*/\s*', s['player']) if x]
            for pl in ps:
                if resolve(n, pl)[0].lower().startswith('tbd'): continue
                gname, ok = resolve(n, pl)
                pk = ('g:' + gname) if ok else ('u:' + gname.lower())
                x = P[pk]; x['key'] = pk; x['names'][gname] += 1; x['matched'] = ok
                frac = 1 / len(ps)
                won = g['sides'][t] == ws
                x['gp'] += frac; x['w'] += frac if won else 0
                if g['sides'][t] == 'spy': x['spy'] += frac; x['spyW'] += frac if won else 0
                else: x['res'] += frac; x['resW'] += frac if won else 0
                x['pts'] += (s['pts'] or 0) * frac
                x['tourn'].add(n)
                if win is not None and t == win: x['titles'].add(n)
players = []
for k, x in P.items():
    players.append({'key': x['key'], 'name': x['names'].most_common(1)[0][0], 'matched': x.get('matched', False), 'gp': round(x['gp'], 2), 'w': round(x['w'], 2), 'wr': round(x['w'] / x['gp'], 3) if x['gp'] else None,
                    'res': round(x['res'], 2), 'resW': round(x['resW'], 2), 'spy': round(x['spy'], 2), 'spyW': round(x['spyW'], 2),
                    'tournaments': list(x['tourn']), 'titles': list(x['titles'])})
players.sort(key=lambda p: (-len(p['tournaments']), -p['gp']))

# ---- aggregate numbers across every finished tournament ----
TYPEN, TBT = {}, {}
allg = spyg = 0
for n, d in T.items():
    if not d['h']: continue
    for g in d['games']:
        if not g['winner']: continue
        allg += 1; sp = g['winner'] == 'Spies'; spyg += sp
        base = g['type'].rstrip('+') if g['type'] not in ('S+',) else 'S+'
        x = TYPEN.setdefault(g['type'], [0, 0]); x[0] += 1; x[1] += sp
        y = TBT.setdefault(g['type'], {}).setdefault(str(n), [0, 0]); y[0] += 1; y[1] += sp
byType = sorted([{'type': k, 'games': v[0], 'spyRate': round(v[1] / v[0], 3)} for k, v in TYPEN.items()], key=lambda x: -x['games'])

def leader_at(hist, frac, key):
    k = max(1, round(frac * (len(hist) - 1)))
    x = hist[k]; NT = len(x['p1'])
    if key == 'pts':
        return max(range(NT), key=lambda t: (x['pts'][t], x['wins'][t]))
    return max(range(NT), key=lambda t: x['p1'][t])
checkpoints = []
for frac in (0.25, 0.5, 0.75, 0.9):
    a = b = m = 0; sl = sf = sw = 0.0
    for n, d in T.items():
        if not d['h']: continue
        h = d['h']; m += 1
        k = max(1, round(frac * (len(h['hist']) - 1))); x = h['hist'][k]
        lp, lf = leader_at(h['hist'], frac, 'pts'), leader_at(h['hist'], frac, 'p1')
        a += lp == h['winner']; b += lf == h['winner']
        sl += x['p1'][lp]; sf += x['p1'][lf]; sw += x['p1'][h['winner']]
    checkpoints.append({'frac': frac, 'tournaments': m, 'pointsLeaderWon': a, 'favouriteWon': b, 'leaderAvg': round(sl / m, 4), 'favAvg': round(sf / m, 4), 'champAvg': round(sw / m, 4)})

# calibration: every team's win chance after every game (before the last), against whether it won
bins = [[0, 0, 0] for _ in range(10)]
brier = cnt = 0
for n, d in T.items():
    if not d['h']: continue
    h = d['h']
    for x in h['hist'][1:-1]:
        for t in range(len(x['p1'])):
            p = x['p1'][t]; o = 1 if t == h['winner'] else 0
            b = min(9, int(p * 10)); bins[b][0] += 1; bins[b][1] += p; bins[b][2] += o
            brier += (p - o) ** 2; cnt += 1
calib = [{'from': i / 10, 'to': (i + 1) / 10, 'n': c, 'avgPred': round(sp / c, 3) if c else None, 'actual': round(o / c, 3) if c else None} for i, (c, sp, o) in enumerate(bins)]
margins = [c['margin'] for c in champs]
agg = {'typeByT': TBT, 'games': allg, 'spyWins': spyg, 'spyRate': round(spyg / allg, 4) if allg else None, 'byType': byType, 'checkpoints': checkpoints,
       'calibration': calib, 'brier': round(brier / cnt, 4) if cnt else None,
       'avgMargin': round(sum(margins) / len(margins), 2), 'closest': min(champs, key=lambda c: c['margin'])['n'], 'widest': max(champs, key=lambda c: c['margin'])['n'],
       'avgLowest': round(sum(c['lowAfterStart']['p'] for c in champs) / len(champs), 4),
       'pEvil': next((d['h'].get('pEvil') for d in T.values() if d['h']), None),
       'pEvilBy': {str(k): v for k, v in sorted({len(d['teams']): d['h'].get('pEvil') for d in T.values() if d['h']}.items())}}

unm = [{'n': n, 'name': p, 'rows': c} for (n, p), c in sorted(UNMATCHED.items())]
def sk(n): return (isinstance(n, str), str(n).zfill(3))
for p in players: p['tournaments'] = sorted(p['tournaments'], key=sk); p['titles'] = sorted(p['titles'], key=sk)
print(json.dumps({'namesCur': NM['map'].get('T%d_name' % CUR, {}), 'unmatched': unm, 'aggregate': agg, 'champions': champs, 'nearMisses': near[:15], 'tournaments': summ, 'players': players}, ensure_ascii=False))
