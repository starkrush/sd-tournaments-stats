# Packs the archive (one entry per tournament, 6p #1-#14 and 8p e1-e4) and the cross-tournament numbers for the page,
# for 6p (x, s), 8p (x8, s8) and both (xall, sall).
# usage: python3 -I build_data.py <workdir> [out.json] [--cur N] [--live N]
#   (default out: <workdir>/archive.json; --live marks a tournament still being played: no winner yet)
import json, sys, os, re
def tids(W, FMT):
    """every tournament with a parsed sheet: 6p as numbers from out/tN.json, 8p as 'eK' from out8/eK.json"""
    six = sorted(int(m.group(1)) for m in (re.match(r't(\d+)\.json$', f) for f in os.listdir(os.path.join(W, 'out'))) if m)
    eight = sorted((m.group(0)[:-5] for m in (re.match(r'e(\d+)\.json$', f) for f in os.listdir(os.path.join(W, 'out8'))) if m), key=lambda k: int(k[1:]))
    return (six if FMT in ('6', 'all') else []) + (eight if FMT in ('8', 'all') else [])
def opt(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
W = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else os.path.join(W, 'archive.json')
CUR = int(opt('--cur', 0)); LIVE = int(opt('--live', 0))
NM = json.load(open(os.path.join(W, 'names.json')))
arch = {}
for n in tids(W, 'all'):
    op, hp = (os.path.join(W, 'out8', n + '.json'), os.path.join(W, 'hist8', n + '.json')) if isinstance(n, str) else (os.path.join(W, 'out', 't%d.json' % n), os.path.join(W, 'hist', 't%d.json' % n))
    d = json.load(open(op))
    h = json.load(open(hp)) if os.path.exists(hp) else None
    if n == LIVE: h = None   # in progress: the page shows it from its live data
    e = {'n': n, 'np': len(d['teams']), 'title': d['title'], 'sheet': d['sheet'], 'teams': [{'name': t['name'], 'color': t['color'], 'ink': t['ink'], 'final': t['final']} for t in d['teams']],
         'games': [[g['label'], g['type'], g['day'] or '', g['winner'][:1], [[x['player'], x['role'], x['pts']] + ([x['coach']] if x.get('coach') else []) for x in g['slots']], ''.join((s or '-')[0] for s in g['sides'])] for g in d['games'] if g['winner']],
         'players': [[p['team'], p['player'], p['gp'], p['w'], p['wr'], p['ded'], p['score']] for p in d['players']],
         'fantasy': [[f['rank'], f['drafter'], f['team'], f['games'], f['pts'], f['ppg']] for f in d['fantasy']],
         'ranking': d['ranking']}
    if h:
        e.update({'winner': h['winner'], 'scoring': h['scoring'], 'symmetric': h['symmetric'], 'deductions': h['deductions'], 'pEvil': h.get('pEvil'),
                  'hist': [[x['g'], x['p1'], x['p3'], x['pts'], x['wins']] for x in h['hist']]})
    # raw name (lower case, captain marks removed) -> global name, where they differ, for the player profile
    NMAP = NM['map'].get(('E%s_name' % n[1:]) if isinstance(n, str) else 'T%d_name' % n, {})
    e['nm'] = {k.lower(): v for k, v in NMAP.items() if k.lower() != v.lower()}
    if n == LIVE: e['live'] = True
    arch[n] = e
out = {'t': arch, 'cur': CUR or None, 'live': bool(LIVE)}
for f, suf in (('6', ''), ('8', '_8'), ('all', '_all')):
    c = json.load(open(os.path.join(W, 'cross%s.json' % suf)))
    st = json.load(open(os.path.join(W, 'stats%s.json' % suf)))
    vf = json.load(open(os.path.join(W, 'verify%s.json' % suf)))
    nteams = sum(len(v) for v in st['teams'].values())
    st['checks'] = {'champions': sum(1 for x in vf['champions'] if x[3]), 'nChampions': len(vf['champions']), 'teams': nteams - len([x for x in vf['teams'] if x[3] is None or x[2][0] != x[3][0]]), 'nTeams': nteams, 'teamDiffs': vf['teams'],
      'byT': {k: {'players': v['players'], 'gp': len(v['gp']), 'w': len(v['w']), 'pts': len(v['pts'])} for k, v in vf['byT'].items()}}
    k = '' if f == '6' else f
    out['x' + k] = c; out['s' + k] = st
s = json.dumps(out, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
open(OUT, 'w').write(s)
print(len(s))
