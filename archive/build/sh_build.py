# Secret Hitler archive, step 2: builds archive/sh.json (read by the page's SH views) from archive/data/sh/
# (made by sh_norm.py), and checks every number it can against the global sheet's Personal Stats tab:
# archive/data/sh/verify.json lists each difference. Bonus games (mode BD) are listed but left out of every count,
# as the sheet does. Name matches to Avalon (the "cross" map) come from archive/data/sh/names_cross.csv ("yes" rows).
# usage: python3 -I archive/build/sh_build.py
import csv, json, os, re
from fractions import Fraction as Fr
B = os.path.dirname(os.path.abspath(__file__)); A = os.path.dirname(B); D = os.path.join(A, 'data', 'sh')
games = json.load(open(os.path.join(D, 'games.json'))); sheet = json.load(open(os.path.join(D, 'sheet.json')))
SP = sheet['players']
def num(f): f = Fr(f).limit_denominator(1000); return int(f) if f.denominator == 1 else round(float(f), 4)
key = lambda s: re.sub(r'[^\w]', '', s.lower())
BASE = {'R': 'Regular', 'S': 'Special', 'Si': 'Silent', 'Ra': 'Rapid', 'VC': 'Voice Chat', 'Bl': 'Blitz', 'Bu': 'Bullet',
        'D': 'Duo', 'Av': 'Avalon SH', 'A': 'Anonymous', 'Em': 'Emotes', 'E>': 'Elo (max)', 'E<': 'Elo (min)', 'BD': 'Bonus'}
# the sheet's own game-type groups (Personal Stats "Game Type Specific" columns); "-S" games also count as Special
CAT = {'R': 'Reg', 'Si': 'Silent', 'Ra': 'Speed', 'Bl': 'Speed', 'Bu': 'Speed', 'VC': 'VC', 'D': 'Duo', 'Av': 'AvaSH',
       'A': 'Anon', 'Em': 'Emotes', 'E>': 'Elo', 'E<': 'Elo', 'S': 'Special'}
def mode_info(m):
    b = re.sub(r'(-S|\+)$', '', m); spec = m.endswith('-S')
    name = ('Custom (board %s)' % b[3:]) if b.startswith('C-B') else BASE.get(b, b)
    cats = (['Custom'] if b.startswith('C-B') else [CAT[b]] if b in CAT else []) + (['Special'] if spec and b != 'S' else [])
    return {'name': name + (' Special' if spec else '') + (' +' if m.endswith('+') else ''), 'base': b, 'cats': cats}

out = {'tournaments': {}, 'players': {}, 'modes': {}, 'cross': {}}
team_ix = {}
for t, d in sorted(sheet['teams'].items(), key=lambda x: int(x[0])):
    T = 'sh' + t
    tms = []
    for i, tm in enumerate(d['teams']):
        team_ix[(int(t), key(tm['name']))] = i
        caps = {r['name']: r['cap'] for r in tm['roster'] if r['name'] and r['cap']}
        tms.append({'name': tm['name'], 'color': '', 'place': tm['place'], 'pts': tm['pts'], 'wins': 0, 'ded': None, 'roster': [], 'caps': caps})
    out['tournaments'][T] = {'n': int(t), 'title': d['title'], 'sheet': sheet['sheets'].get(t, ''), 'dates': '', 'org': '', 'complete': True,
                             'teams': tms, 'winner': None, 'mvp': '', 'darkHorse': '', 'games': [], 'hist': None}
def team_of(t, n):
    b = SP.get(n, {}).get('byT', {}).get(str(t)); return team_ix.get((t, key(b['team']))) if b else None
# rosters: everyone the sheet lists on a team that tournament (current names), captain then vice-captain first
for n, p in SP.items():
    for t, b in p['byT'].items():
        out['tournaments']['sh' + t]['teams'][team_ix[(int(t), key(b['team']))]]['roster'].append(n)
for tr in out['tournaments'].values():
    for tm in tr['teams']:
        o = {'C': 0, 'VC': 1}
        tm['roster'].sort(key=lambda n: (o.get(tm['caps'].get(n), 2), n.lower()))
        tm['caps'] = {n: c for n, c in tm['caps'].items() if n in tm['roster']}
    best = [i for i, tm in enumerate(tr['teams']) if tm['place'] == 1]
    tr['winner'] = best[0] if len(best) == 1 else best
# games, per-team wins and per-player numbers (ours)
pl = {}
def P(n):
    return pl.setdefault(n, {'gp': Fr(0), 'gw': Fr(0), 'coach': [Fr(0), Fr(0)], 'L': [Fr(0), Fr(0)], 'F': [Fr(0), Fr(0)], 'H': [Fr(0), Fr(0)],
                             'cats': {}, 'byT': {}})
tpts = {}
for x in games:
    T = 'sh%d' % x['t']; tr = out['tournaments'][T]
    g = {'g': x['g'], 'mode': x['mode'], 'val': x['val'], 'pts': x.get('pts'), 'win': x['win'], 'method': x.get('method'),
         'slots': [{'p': s[0], 't': team_of(x['t'], s[0]), 'r': s[1], 'coach': s[2]} for s in x['slots']]}
    if x.get('bonus'): g['bonus'] = True
    tr['games'].append(g)
    if x.get('bonus'): continue
    v = Fr(x['val']).limit_denominator(12); mi = mode_info(x['mode'])
    m = out['modes'].setdefault(x['mode'], {'name': mi['name'], 'cats': mi['cats'], 'games': Fr(0), 'libWins': Fr(0)})
    m['games'] += v; m['libWins'] += v if x['win'] == 'L' else 0
    for s in g['slots']:
        won = (s['r'] == 'L') == (x['win'] == 'L')
        p = P(s['p']); p['gp'] += v; p['gw'] += v if won else 0
        p[s['r']][0] += v; p[s['r']][1] += v if won else 0
        for c in mi['cats']:
            cc = p['cats'].setdefault(c, [Fr(0), Fr(0)]); cc[0] += v; cc[1] += v if won else 0
        bt = p['byT'].setdefault(T, {'team': s['t'], 'gp': Fr(0), 'gw': Fr(0), 'pts': Fr(0)})
        bt['gp'] += v; bt['gw'] += v if won else 0
        if won:
            tr['teams'][s['t']]['wins'] += v
            if x.get('pts') is not None: bt['pts'] += Fr(x['pts']).limit_denominator(12); tpts[(T, s['t'])] = tpts.get((T, s['t']), Fr(0)) + Fr(x['pts']).limit_denominator(12)
        if s['coach']:
            c = P(s['coach']); c['coach'][0] += v; c['coach'][1] += v if won else 0
# deductions where every game of the tournament has points: sheet total minus points won
withpts = {T for T, tr in out['tournaments'].items() if tr['games'] and all(g['pts'] is not None for g in tr['games'] if not g.get('bonus'))}
for T, tr in out['tournaments'].items():
    for i, tm in enumerate(tr['teams']):
        tm['wins'] = num(tm['wins'])
        # sheet total minus the points read per game: not shown as deductions yet, as the per-game points don't always
        # add up to the sheet's totals (kept in verify.json until the tournament sheets' deductions are read)
        if T in withpts and tm['pts'] is not None: tm['_gap'] = num(Fr(tm['pts']).limit_denominator(12) - tpts.get((T, i), 0))
for m in out['modes'].values(): m['games'] = num(m['games']); m['libWins'] = num(m['libWins'])
for n, p in sorted(pl.items(), key=lambda x: x[0].lower()):
    s = SP.get(n, {})
    places = [0] * 7
    for T, b in p['byT'].items():
        pc = out['tournaments'][T]['teams'][b['team']]['place']
        if pc: places[pc - 1] += 1
    o = {'gp': num(p['gp']), 'gw': num(p['gw']), 'score': s.get('score'), 'coach': num(p['coach'][0]), 'coachW': num(p['coach'][1]),
         'L': [num(a) for a in p['L']], 'F': [num(a) for a in p['F']], 'H': [num(a) for a in p['H']],
         'cats': {c: [num(a) for a in v] for c, v in sorted(p['cats'].items())}, 'places': places,
         'byT': {T: {'team': b['team'], 'gp': num(b['gp']), 'gw': num(b['gw']), 'score': s.get('byT', {}).get(T[2:], {}).get('score')}
                 for T, b in sorted(p['byT'].items(), key=lambda x: int(x[0][2:]))}}
    if s.get('old'): o['old'] = s['old']
    out['players'][n] = o
# cross-game names: the owner's "yes" rows (SH name -> Avalon global name)
cur = {n.lower(): n for n in SP}; old = sheet['old']
for r in csv.DictReader(open(os.path.join(D, 'names_cross.csv'), encoding='utf-8')):
    ans = (r.get('your_call (yes/no/other name)') or '').strip()
    if ans.lower() == 'yes' or (ans and ans.lower() != 'no'):
        n = cur.get(r['sh_name'].strip().lower()) or old.get(r['sh_name'].strip().lower()) or r['sh_name'].strip()
        out['cross'][n] = r['avalon_name'].strip() if ans.lower() == 'yes' else ans
# extras (sh_extra.py): MVP, Dark Horse and organisers from the global sheet's Global tab, fantasy leagues from each tournament
# sheet; odds after every game (sh_hist.js, run on this file: node archive/build/sh_hist.js archive/sh.json archive/data/sh/hist.json)
def pname(raw):
    """a name as the sheets write it -> the player's current name (or as written when no player matches)"""
    k = raw.strip().lower(); return cur.get(k) or old.get(k) or raw.strip()
xp = os.path.join(D, 'extra.json')
if os.path.exists(xp):
    X = json.load(open(xp))
    for n, h in X['hof'].items():
        tr = out['tournaments'].get('sh' + n)
        if not tr: continue
        tr['mvp'] = ' / '.join(pname(x) for x in re.split(r'\s*/\s*', h['mvp']) if x)
        tr['darkHorse'] = ' / '.join(pname(x) for x in re.split(r'\s*/\s*', h['darkHorse']) if x)
    for n, o in X['org'].items():
        if 'sh' + n in out['tournaments']: out['tournaments']['sh' + n]['org'] = o
    for n, f in X['fantasy'].items():
        if 'sh' + n not in out['tournaments']: continue
        out['tournaments']['sh' + n]['fantasy'] = {'opt': f['opt'], 'rows': [[r['place'], pname(r['drafter']), r['team'], r['games'], r['wins'], r['pts']] for r in f['rows']]}
hp = os.path.join(D, 'hist.json')
if os.path.exists(hp):
    H = json.load(open(hp)); out['pF'] = H['pF']; out['sims'] = H['sims']
    for T, h in H['t'].items():
        if T in out['tournaments']: out['tournaments'][T].update({'hist': h['hist'], 'gap': h['ded'], 'scoring': h['scoring']})
gaps = {(T, i): tm.pop('_gap') for T, tr in out['tournaments'].items() for i, tm in enumerate(tr['teams']) if '_gap' in tm}
json.dump(out, open(os.path.join(A, 'sh.json'), 'w'), ensure_ascii=False, separators=(',', ':'))

# ---- verify against the sheet's Personal Stats (fractions shown there are rounded, so allow 0.06)
diff = lambda a, b: a is None or b is None or abs(float(a) - float(b)) > 0.06
rep = {'players': [], 'byT': [], 'teams': [], 'scores': [], 'summary': {}}
for n, s in SP.items():
    o = out['players'].get(n, {'gp': 0, 'gw': 0, 'L': [0, 0], 'F': [0, 0], 'H': [0, 0], 'cats': {}, 'places': [0] * 7, 'byT': {}, 'coach': 0, 'coachW': 0})
    bad = {}
    for k in ('gp', 'gw'):
        if diff(o[k], s[k]): bad[k] = [o[k], s[k]]
    for k in ('L', 'F', 'H'):
        if diff(o[k][0], s[k][0]) or diff(o[k][1], s[k][1]): bad[k] = [o[k], s[k]]
    for c, v in s['cats'].items():
        ov = o['cats'].get(c, [0, 0])
        if diff(ov[0], v[0]) or diff(ov[1], v[1]): bad['cat ' + c] = [ov, v]
    if o['places'] != s['places']: bad['places'] = [o['places'], s['places']]
    if diff(o['coach'], s['coach']['gp']) or diff(o['coachW'], s['coach']['gw']): bad['coach'] = [[o['coach'], o['coachW']], [s['coach']['gp'], s['coach']['gw']]]
    if bad: rep['players'].append({'name': n, 'ours_vs_sheet': bad})
    for t, b in s['byT'].items():
        ob = o['byT'].get('sh' + t, {'gp': 0, 'gw': 0})
        if diff(ob['gp'], b['gp']) or diff(ob['gw'], b['gw']):
            rep['byT'].append({'t': int(t), 'name': n, 'team': b['team'], 'gp': [ob['gp'], b['gp']], 'gw': [ob['gw'], b['gw']]})
        if 'sh' + t in withpts:
            mine = pl.get(n, {}).get('byT', {}).get('sh' + t, {}).get('pts', 0)
            if diff(num(mine), b['score']): rep['scores'].append({'t': int(t), 'name': n, 'points_won': num(mine), 'sheet_score': b['score']})
for T in sorted(withpts, key=lambda x: int(x[2:])):
    for tm in out['tournaments'][T]['teams']:
        if gaps.get((T, out['tournaments'][T]['teams'].index(tm))): rep['teams'].append({'t': int(T[2:]), 'team': tm['name'], 'sheet_pts': tm['pts'], 'sheet_minus_points_won': gaps[(T, out['tournaments'][T]['teams'].index(tm))]})
rep['summary'] = {'players': len(SP), 'players_all_match': len(SP) - len(rep['players']), 'player_tournaments': sum(len(s['byT']) for s in SP.values()),
                  'player_tournaments_gp_gw_match': sum(len(s['byT']) for s in SP.values()) - len(rep['byT']),
                  'tournaments_with_game_points': sorted(int(T[2:]) for T in withpts), 'score_differences': len(rep['scores'])}
json.dump(rep, open(os.path.join(D, 'verify.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps(rep['summary']))
