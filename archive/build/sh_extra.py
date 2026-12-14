# Secret Hitler extras the game rows don't carry: MVP, Dark Horse and organisers (the global sheet's Global tab) and each
# tournament's fantasy league (its "Fantasy League" tab). Reads the sheets through their htmlview pages (sh_sheet.py).
# usage: python3 -I archive/build/sh_extra.py   -> archive/data/sh/extra.json (sh_build.py adds it to archive/sh.json)
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sh_sheet
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'sh')
GLOBAL = '1au5YS0hmneOv8kEA75VOxgcPIUya2EB19hWXl7oII-A'
sheets = json.load(open(os.path.join(D, 'sheet.json')))['sheets']
out = {'hof': {}, 'org': {}, 'fantasy': {}}

def tno(s):
    m = re.match(r'\s*(\d+)(st|nd|rd|th)\s+Tourney', s or ''); return int(m.group(1)) if m else None
def ranges(s):
    """'Jules (1-10), Lemarcus (11), Anji (12-16)' -> {n: [names]}"""
    got = {}
    for name, rg in re.findall(r'([^,():]+?)\s*\(([\d,\s-]+)\)', s):
        for part in rg.split(','):
            a, _, b = part.strip().partition('-')
            if not a.strip().isdigit(): continue
            for n in range(int(a), int(b or a) + 1): got.setdefault(n, []).append(name.strip())
    return got

tabs = dict(sh_sheet.tabs(GLOBAL))
G = sh_sheet.grid(GLOBAL, tabs['Global'])
txt = lambda c: c['t'] if isinstance(c, dict) else c
org = co = {}
for r in G:
    cells = [txt(c) for c in r]
    for c in cells:
        if c.startswith('Tourney Organiser:'): org = ranges(c.split(':', 1)[1])
        if c.startswith('CO-Organiser:'): co = ranges(c.split(':', 1)[1])
    # hall of fame rows: "<n>th Tourney", winning team, MVP, Dark Horse
    for i, c in enumerate(cells):
        n = tno(c)
        if n and i + 3 < len(cells): out['hof'][n] = {'mvp': cells[i + 2].strip(), 'darkHorse': cells[i + 3].strip()}
for n in sorted(set(org) | set(co)):
    s = ', '.join(org.get(n, []))
    if co.get(n): s += (' with ' if s else '') + ', '.join(co[n])
    out['org'][n] = s

def fnum(s):
    s = str(s).replace(',', '').strip()
    m = re.match(r'^(-?\d+)?\s*(?:(\d+)/(\d+))?$', s)   # 36, 36 2/3, 2/3
    if s and m and (m.group(1) or m.group(2)):
        return round(int(m.group(1) or 0) + (int(m.group(2)) / int(m.group(3)) if m.group(2) else 0), 4)
    try: return float(s)
    except ValueError: return None
for n, sid in sorted(sheets.items(), key=lambda x: int(x[0])):
    tb = [(nm, g) for nm, g in sh_sheet.tabs(sid) if 'fantasy league' in nm.lower()]
    if not tb: continue
    g = sh_sheet.grid(sid, tb[0][1])
    hr = next((i for i, r in enumerate(g) if any(txt(c).strip() == 'Drafter' for c in r)), None)
    if hr is None: print('SH', n, 'fantasy: no header'); continue
    H = [txt(c).strip() for c in g[hr]]
    # side by side tables (SH #6: teams, then a sorted leaderboard): take the one with a Position column if any
    starts = [i for i, h in enumerate(H) if h == 'Drafter']
    d0 = next((i for i in starts if i > 0 and H[i - 1] in ('Position', 'Rank')), starts[0])
    def colf(*names):
        return next((i for i in range(d0, len(H)) if H[i] in names), None)
    ct, cs, cp, cw = colf('Team'), colf('Score', 'Points', 'Total'), colf('Played', 'Games Played', 'GP'), colf('Won', 'Games Won', 'GW')
    rows, opt = [], None
    for r in g[hr + 1:]:
        c = [txt(x).strip() for x in r] + [''] * len(H)
        if not c[d0]:
            if rows: break
            continue
        sc = fnum(c[cs]) if cs is not None else None
        if sc is None: continue
        e = {'drafter': c[d0], 'team': c[ct] if ct is not None else '', 'pts': sc,
             'games': fnum(c[cp]) if cp is not None else None, 'wins': fnum(c[cw]) if cw is not None else None}
        if re.search(r'optimal', e['team'] + ' ' + e['drafter'], re.I): opt = sc; continue
        rows.append(e)
    rows.sort(key=lambda e: -e['pts'])
    for i, e in enumerate(rows): e['place'] = 1 + sum(1 for x in rows if x['pts'] > e['pts'])
    out['fantasy'][n] = {'rows': rows, 'opt': opt}
    print('SH', n, 'fantasy', len(rows), 'entries, top', rows[0]['drafter'] if rows else None, rows[0]['pts'] if rows else None, 'opt', opt)
json.dump(out, open(os.path.join(D, 'extra.json'), 'w'), ensure_ascii=False, indent=1)
print('hof', len(out['hof']), 'org', len(out['org']))
