# Secret Hitler: what each tournament sheet's own tabs add to the global sheet (read through htmlview pages, sh_sheet.py):
# - every team's tab: the points each player scored in every game (a column per game; SH #1 has rows), summed per team,
#   which is the team's points per game with any deduction in it, and each player's draft round or pick where listed
# - the Leaderboard: each team's colour (the background of its name cell)
# - the Leaderboard / Schedule: the dates, where a sheet gives them
# usage: python3 -I archive/build/sh_tabs.py [--cache DIR]   -> archive/data/sh/tabs.json (sh_build.py adds it to archive/sh.json)
import datetime, html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sh_sheet
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'sh')
SH = json.load(open(os.path.join(D, 'sheet.json')))
CACHE = sys.argv[sys.argv.index('--cache') + 1] if '--cache' in sys.argv else None
def cached(k, fn):
    if not CACHE: return fn()
    os.makedirs(CACHE, exist_ok=True); f = os.path.join(CACHE, re.sub(r'\W+', '_', k) + '.json')
    if os.path.exists(f): return json.load(open(f))
    v = fn(); json.dump(v, open(f, 'w')); return v
TABS = {}
def tabs(n):
    if n not in TABS: TABS[n] = cached(n + '__tabs', lambda: sh_sheet.tabs(SH['sheets'][n]))
    return TABS[n]
def grid(n, name): return cached(n + '_' + name, lambda: sh_sheet.grid(SH['sheets'][n], dict(tabs(n))[name]))
t = lambda c: c['t'] if isinstance(c, dict) else c
key = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
def fnum(s):
    s = str(s).strip().replace(',', '')
    m = re.match(r'^(-?)(\d+)?\s*(?:(\d+)/(\d+))?$', s)
    if s and m and (m.group(2) or m.group(3)):
        v = int(m.group(2) or 0) + (int(m.group(3)) / int(m.group(4)) if m.group(3) else 0); return -v if m.group(1) else v
    try: return float(s)
    except ValueError: return None
def gno(s):
    m = re.match(r'^Game\s*(\d+)', str(s).strip()); return m.group(1) if m else None
STD = re.compile(r'leaderboard|schedule|games|personal|fantasy|videos|coaching|birthday|team stats|formatt|optimal|exporter|importer|deduction', re.I)
def team_tabs(n):
    names = [x['name'] for x in SH['teams'][n]['teams']]; tb = [k for k, _ in tabs(n)]; out = {}
    for i, nm in enumerate(names):
        c = [k for k in tb if key(k) == key(nm)] or [k for k in tb if key(nm) and len(key(k)) > 3 and (key(nm) in key(k) or key(k) in key(nm))]
        if c: out[i] = c[0]
    left = [i for i in range(len(names)) if i not in out]; rest = [k for k in tb if k not in out.values() and not STD.search(k)]
    if len(left) == 1 and len(rest) == 1: out[left[0]] = rest[0]
    return out
def parse(g):
    res = {'games': {}, 'players': []}
    hr = next((i for i, r in enumerate(g) if sum(1 for c in r if gno(t(c))) >= 3), None)
    if hr is None:  # SH #1: a row per game, a column per member
        for r in g:
            c = [t(x) for x in r]
            if c and gno(c[0]): res['games'][gno(c[0])] = sum(fnum(x) for x in c[1:] if fnum(x) is not None)
            if c and c[0] == 'Team Member': res['players'] = [[x, ''] for x in c[1:] if x]
        return res
    H = [t(c) for c in g[hr]]; gc = {j: gno(h) for j, h in enumerate(H) if gno(h)}; first = min(gc)
    lab = {}
    for r in g[max(0, hr - 3):hr + 1]:
        for j, c in enumerate(r[:first]):
            if t(c): lab[j] = t(c)
    rcol = next((j for j, v in lab.items() if re.search(r'round|draft', v, re.I)), None)
    rkind = 'pick' if rcol is not None and re.search(r'pick', lab[rcol], re.I) else 'round'
    for r in g[hr + 1:]:
        c = [t(x) for x in r] + [''] * len(H)
        nm = next((x for x in c[:first] if x and fnum(x) is None and x not in ('(C)', '(VC)', 'C', 'VC')), '')
        if re.match(r'final|total', nm, re.I): break
        if not nm: continue
        for j, k in gc.items():
            v = fnum(c[j])
            if v is not None: res['games'][k] = round(res['games'].get(k, 0) + v, 4)
        rv = c[rcol].strip() if rcol is not None else ''
        res['players'].append([nm, 'C' if rv in ('(C)', 'C') else rv])
    res['draft'] = rkind if rcol is not None else None
    return res
def colours(n):
    """each team's colour: the background of its name cell on the Leaderboard"""
    lb = next((k for k, _ in tabs(n) if 'leaderboard' in k.lower()), None)
    if not lb: return {}
    h = cached(n + '_lbhtml', lambda: sh_sheet.get('https://docs.google.com/spreadsheets/d/%s/htmlview/sheet?headers=false&gid=%s' % (SH['sheets'][n], dict(tabs(n))[lb])))
    css = dict(re.findall(r'\.(s\d+)\{([^}]*)\}', h)); out = {}
    cells = [(m.group(1), html.unescape(re.sub(r'<[^>]+>', '', m.group(2))).strip()) for m in re.finditer(r'<td class="(s\d+)"[^>]*>(.*?)</td>', h)]
    for i, tm in enumerate(SH['teams'][n]['teams']):
        for cl, txt in cells:
            if txt and key(txt) == key(tm['name']):
                m = re.search(r'background-color:(#[0-9a-fA-F]{6})', css.get(cl, ''))
                if m and m.group(1).lower() not in ('#ffffff',): out[i] = m.group(1).lower(); break
    return out
MON = {m: i + 1 for i, m in enumerate(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'])}
DOW = {d: i for i, d in enumerate(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])}
def dates(n, after):
    """first and last day, where the Leaderboard or Schedule names them (year from the weekday, after the last tournament)"""
    txt = []
    for k, _ in tabs(n):
        if re.search(r'leaderboard|schedule', k, re.I): txt += [t(c).replace('\n', ' ') for r in grid(n, k) for c in r if t(c)]
    rng = next((s for s in txt if re.match(r'^[A-Z][a-z]+ \d{1,2} to [A-Z][a-z]+ \d{1,2}$', s)), None)
    days = []
    for s in txt:
        m = re.match(r'^([A-Z][a-z]+),?\s+([A-Z][a-z]+)\.?\s+(\d{1,2})(st|nd|rd|th)?$', s)
        if m and m.group(2)[:3].lower() in MON: days.append((DOW.get(m.group(1)[:3].lower()), MON[m.group(2)[:3].lower()], int(m.group(3))))
    if rng:
        a, b = rng.split(' to '); a = a.split(); b = b.split()
        first, last = (None, MON[a[0][:3].lower()], int(a[1])), (None, MON[b[0][:3].lower()], int(b[1]))
        # these older sheets start on a Wednesday (their schedule's first column)
        dow = 2
    elif days: first, last, dow = days[0], days[-1], days[0][0]
    else: return None
    for y in range(after.year if after else 2018, 2031):
        try: d0 = datetime.date(y, first[1], first[2])
        except ValueError: continue
        if (after is None or d0 > after) and d0.weekday() == dow:
            d1 = datetime.date(y + (1 if (last[1], last[2]) < (first[1], first[2]) else 0), last[1], last[2])
            return d0, d1
    return None
out = {}; prev = None
for n in sorted(SH['sheets'], key=int):
    o = {'teams': {}, 'colours': colours(n)}
    for i, tab in team_tabs(n).items(): o['teams'][i] = parse(grid(n, tab))
    sg = next((k for k, _ in tabs(n) if re.search(r'schedule \+ games', k, re.I)), None)
    if not o['teams'] and sg:
        # SH #16: no team tabs, but its "Schedule + Games" tab has each team's player, role and points for every game (part)
        g = grid(n, sg); hr = next(i for i, r in enumerate(g) if any(t(c) == 'Points' for c in r))
        H = [t(c) for c in g[hr]]; cols = {}
        for i, tm in enumerate(SH['teams'][n]['teams']):
            j = next((j for j, h in enumerate(H) if h and key(h) == key(tm['name'])), None)
            if j is not None: cols[i] = j
        for i, j in cols.items(): o['teams'][i] = {'games': {}, 'players': [], 'draft': None}
        for r in g[hr + 1:]:
            c = [t(x) for x in r]; m = re.match(r'^Game\s*(\d+)', c[2] if len(c) > 2 else '')
            if not m: continue
            for i, j in cols.items():
                v = fnum(c[j + 2]) if j + 2 < len(c) else None
                if v is not None: o['teams'][i]['games'][m.group(1)] = round(o['teams'][i]['games'].get(m.group(1), 0) + v, 4)
    dd = dates(n, prev)
    if dd: prev = dd[1]; o['dates'] = [dd[0].isoformat(), dd[1].isoformat()]
    out[n] = o
    print('SH', n, 'team tabs', len(o['teams']), 'colours', len(o['colours']), 'dates', o.get('dates'), 'draft', {v.get('draft') for v in o['teams'].values()})
json.dump(out, open(os.path.join(D, 'tabs.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
