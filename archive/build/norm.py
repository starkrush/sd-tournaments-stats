# Reads one past tournament workbook (any layout from #1 to #14) into one plain object.
# usage: python3 -I norm.py <n> <xlsx> <sheet_id>  -> prints JSON
import sys, re, json, datetime as dt, warnings, collections
warnings.filterwarnings("ignore")
import openpyxl

N, path, sid = int(sys.argv[1]), sys.argv[2], sys.argv[3]
NP = int(sys.argv[4]) if len(sys.argv) > 4 else 6  # players per game: 6 (2 spies) or 8 (3 spies)
NE = 3 if NP == 8 else 2
wb = openpyxl.load_workbook(path, data_only=True)
SPY = re.compile(r'^(morgana|assassin|mordred|oberon|minion|spy|minion of mordred|ass+a+s+in|assaasin)$', re.I)
warn = []

def s(v): return '' if v is None else str(v).strip()
def num(v):
    if isinstance(v, bool): return None
    if isinstance(v, (int, float)): return float(v)
    try: return float(s(v)) if s(v) else None
    except ValueError: return None

ms = wb['Main Scoreboard']
rows = [list(r) for r in ms.iter_rows()]
vals = [[c.value for c in r] for r in rows]

# header row: the one holding 'Winner'
hr = next(i for i, r in enumerate(vals) if any(s(v) == 'Winner' for v in r))
H = vals[hr]
wcol = next(j for j, v in enumerate(H) if s(v) == 'Winner')
pcols = [j for j, v in enumerate(H) if s(v) == 'Player'][:NP]
assert len(pcols) == NP, pcols
tcol = next((j for j, v in enumerate(H) if s(v) in ('Type', 'Game Type')), None)
gcol = next((j for j, v in enumerate(H) if s(v) == 'Game #'), 2)
tz_hdr = [s(v) for v in H if s(v).startswith('Time')]
ccol = next((j for j, v in enumerate(H) if s(v).upper() in ('COACHES', 'COACH')), None)
COACH_RE = re.compile(r'coach(?:ed)?\s*(?:by)?\s*:?\s*([^\n]+)', re.I)

THEME = []
if wb.loaded_theme:
    tx = wb.loaded_theme.decode('utf-8', 'replace') if isinstance(wb.loaded_theme, bytes) else wb.loaded_theme
    blk = re.search(r'<a:clrScheme.*?</a:clrScheme>', tx, re.S)
    if blk:
        for tag in ('dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'):
            m2 = re.search(r'<a:%s>.*?(?:srgbClr val|lastClr)="([0-9A-Fa-f]{6})"' % tag, blk.group(0), re.S)
            THEME.append('#' + m2.group(1).upper() if m2 else None)
        # xlsx theme indexes put lt1 before dk1 and lt2 before dk2
        if len(THEME) == 10: THEME = [THEME[1], THEME[0], THEME[3], THEME[2]] + THEME[4:]
def colour(col):
    if col is None: return None
    if col.type == 'rgb' and isinstance(col.rgb, str) and len(col.rgb) == 8 and col.rgb != '00000000': return '#' + col.rgb[2:]
    if col.type == 'theme' and col.theme is not None and col.theme < len(THEME) and not col.tint: return THEME[col.theme]
    return None
def fill(c):
    return colour(c.fill.fgColor) if c.fill is not None else None

teams = []
for j in pcols:
    name = s(vals[hr - 1][j]) or s(vals[hr - 2][j] if hr >= 2 else '')
    teams.append({'name': name, 'color': fill(rows[hr - 1][j]), 'ink': None})
    teams[-1]['ink'] = colour(rows[hr - 1][j].font.color) if rows[hr - 1][j].font else None

LAB = re.compile(r'^(?:Game\s*)?(\d+)\s*([A-C])?\s*(?:\(([^)]*)\))?$', re.I)
TYPEMAP = {'S': 'S', 'D': 'D', 'VC': 'V', 'V': 'V', 'S+': 'S+', 'B': 'B', 'A': 'A', 'N': 'N', 'C': 'C'}
games, day, footer = [], None, {}
for i in range(hr + 1, len(vals)):
    r = vals[i]
    raw = r[gcol]
    lab = s(int(raw) if isinstance(raw, float) and raw == int(raw) else raw)
    m = LAB.match(lab)
    if not m:
        key = None
        for j in pcols:
            k = s(r[j + 1]) if j + 1 < len(r) else ''
            if k in ('Score', 'Wins', 'Deductions', 'Total'): key = k
        if key: footer[key] = [num(r[j + 2]) for j in pcols]
        elif all(num(r[j + 2]) is not None for j in pcols) and not any(s(r[j]) for j in pcols): footer.setdefault('Total', [num(r[j + 2]) for j in pcols])
        continue
    n, part, suf = int(m.group(1)), (m.group(2) or '').upper(), (m.group(3) or '').strip().upper()
    typ = s(r[tcol]) if tcol is not None else TYPEMAP.get(suf, suf or 'R')
    if isinstance(r[1], dt.datetime): day = r[1].date().isoformat()
    elif s(r[1]): day = s(r[1]).replace('\n', ' ')
    slots = [{'player': s(r[j]), 'role': s(r[j + 1]), 'pts': num(r[j + 2])} for j in pcols]
    # coaches: a cell note "Coached by X" on the player (#4 to #11, #13), a COACHES block in the row (#12, #13),
    # or "coach/player" in the cell (#2, #3), as the global sheet reads them
    for k, j in enumerate(pcols):
        x = slots[k]; co = ''
        cm = rows[i][j].comment
        if cm:
            mm = COACH_RE.findall(cm.text or '')
            if mm: co = mm[-1].strip()
        if ccol is not None and ccol + k < len(r) and s(r[ccol + k]): co = s(r[ccol + k])
        if '/' in x['player']:
            a2, b2 = [q.strip() for q in x['player'].split('/', 1)]
            co, x['player'] = a2, b2
        if co: x['coach'] = co
    w = s(r[wcol])
    if not w and not any(x['player'] for x in slots): continue
    games.append({'label': '%d%s' % (n, part), 'n': n, 'part': part, 'type': typ or 'R', 'day': day,
                  'slots': slots, 'winner': w if w in ('Resistance', 'Spies') else ''})

# sides: by role when the roles give exactly two spies, else by who scored
for g in games:
    sd = ['spy' if SPY.match(x['role'].strip()) else ('res' if x['role'] else '') for x in g['slots']]
    if sd.count('spy') != NE and g['winner']:
        w = 'spy' if g['winner'] == 'Spies' else 'res'
        by = [w if (x['pts'] or 0) > 0 else ('res' if w == 'spy' else 'spy') for x in g['slots']]
        if by.count('spy') == NE: sd = by
        warn.append('game %s: roles %s do not give %d spies; sides %s' % (g['label'], [x['role'] for x in g['slots']], NE, 'from points' if by.count('spy') == NE else 'unclear'))
    g['sides'] = sd

# short scoreboard: final team points (and wins where the sheet keeps them)
ss = [[c for c in r] for r in wb['Short Scoreboard + Player List'].iter_rows(values_only=True)]
names = [t['name'] for t in teams]
final = {}
for r in ss:
    b = s(r[1]) if len(r) > 1 else ''
    if b in names and len(r) > 2 and num(r[2]) is not None and b not in final:
        final[b] = {'pts': num(r[2]), 'wins': num(r[3]) if len(r) > 3 and s(ss[1][3] if len(ss) > 1 else '') == 'Wins' else None}
    elif len(r) > 3 and s(r[2]) in names and num(r[3]) is not None and s(r[2]) not in final:  # 8p #1 and #2: name in column C
        final[s(r[2])] = {'pts': num(r[3]), 'wins': None}
for t in teams:
    f = final.get(t['name'])
    if not f: warn.append('team %r not on the short scoreboard' % t['name'])
    t['final'] = f['pts'] if f else None
    t['finalWins'] = f['wins'] if f else None

# personal scores: the left block under the 'Team' / 'Player' header
players, teamDed = [], []
if 'Personal Scores + Stats' in wb.sheetnames:
    pr = [list(r) for r in wb['Personal Scores + Stats'].iter_rows(values_only=True)]
    h = next((i for i, r in enumerate(pr) if len(r) > 2 and s(r[1]) == 'Team' and s(r[2]) == 'Player'), None)
    if h is not None:
        hd = pr[h]; col = {}
        for j in range(1, len(hd)):
            k = s(hd[j])
            if k in col and k in ('Team', 'Player'): break
            if k and k not in col: col[k] = j
        sub = pr[h + 1] if h + 1 < len(pr) else []
        tdc = next((j for j in range(len(sub)) if s(sub[j]) == 'Team'), None)
        why_c = col.get('Deduction Reasons', col.get('Deduction Reason'))
        for r in pr[h + 1:]:
            tm, pl = s(r[col['Team']]), s(r[col['Player']])
            if tdc is not None and tm in names and num(r[tdc]):
                mg = re.search(r'\bG(?:ame)?\s*(\d+)', s(r[why_c]) if why_c is not None else '')
                teamDed.append({'team': names.index(tm), 'pts': num(r[tdc]), 'game': int(mg.group(1)) if mg else None, 'player': pl, 'why': s(r[why_c]) if why_c is not None else ''})
            if not tm or not pl or tm not in names: continue
            g = lambda k: num(r[col[k]]) if k in col else None
            players.append({'team': tm, 'player': pl, 'gp': g('GP'), 'w': g('W'), 'wr': g('WR'), 'ded': g('Deductions'),
                            'why': s(r[col['Deduction Reasons']]) if 'Deduction Reasons' in col else (s(r[col['Deduction Reason']]) if 'Deduction Reason' in col else ''),
                            'score': g('Score')})

# fantasy league (from #6): the ranked list under the 'Drafter' header; Discord ids left out
fantasy = []
fz_name = 'Fantasy (new)' if 'Fantasy (new)' in wb.sheetnames else ('Fantasy' if 'Fantasy' in wb.sheetnames else None)
if fz_name:
    fr = [list(r) for r in wb[fz_name].iter_rows(values_only=True)]
    h = next((i for i, r in enumerate(fr) if 'Drafter' in [s(v) for v in r[:5]]), None)
    if h is not None:
        hd = [s(v) for v in fr[h]]
        dc = hd.index('Drafter'); tc = hd.index('Teamname') if 'Teamname' in hd else dc + 1
        gc, ptc, ppc = hd.index('Games'), hd.index('Points'), hd.index('PPG')
        pcs = [j for j, v in enumerate(hd) if v == 'Player']
        seen = set()
        for r in fr[h + 1:]:
            if len(r) <= ptc or not s(r[tc]) or not s(r[0]): continue
            key = s(r[dc]) + '|' + s(r[tc])
            if key in seen: continue
            seen.add(key)
            picks = [{'player': s(r[j]), 'g': num(r[j + 1]), 'pts': num(r[j + 2])} for j in pcs if j + 2 < len(r) and s(r[j])]
            fantasy.append({'rank': s(r[0]), 'drafter': s(r[dc]), 'team': s(r[tc]), 'games': num(r[gc]), 'pts': num(r[ptc]), 'ppg': num(r[ppc]), 'picks': picks})

# final ranking as the sheet sorts it (the second TEAMS / POINTS block, where there is one)
ranking = []
for r in ss:
    for j in range(4, min(len(r), 9)):
        if s(r[j]) in names and j + 1 < len(r) and num(r[j + 1]) is not None and s(r[j]) not in ranking and (j > 3):
            if any(s(x[j]) == 'TEAMS' for x in ss[:4] if len(x) > j): ranking.append(s(r[j]))

out = {'n': N, 'np': NP, 'sheet': sid, 'title': wb.properties.title or '', 'teams': teams, 'games': games,
       'footer': footer, 'players': players, 'teamDed': teamDed, 'fantasy': fantasy, 'ranking': ranking, 'tz': tz_hdr, 'warn': warn}
print(json.dumps(out, ensure_ascii=False, default=str))
