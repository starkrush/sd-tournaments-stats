# Reads a link-viewable Google Sheet through its htmlview pages (all served from docs.google.com, no login), as grids
# of displayed text, hidden columns left out. Used by sh_norm.py for the Secret Hitler archive.
# usage: python3 -I sh_sheet.py <sheet id> <out dir> [tab names...]   -> <out dir>/<tab>.json ([[cell]], a linked cell is {"t","href"})
import html.parser, json, os, re, sys, time, urllib.request
def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=120) as r: return r.read().decode('utf-8')
        except Exception as e: err = e; time.sleep(3 * (i + 1))
    raise RuntimeError('%s: %s' % (url, err))
def tabs(sid):
    h = get('https://docs.google.com/spreadsheets/d/%s/htmlview' % sid)
    return [(json.loads('"%s"' % n.replace('\\x', '\\u00')), g) for n, g in re.findall(r'\{name: "((?:[^"\\]|\\.)*)", pageUrl: "[^"]*", gid: "(-?\d+)"', h)]
class P(html.parser.HTMLParser):
    def __init__(s): super().__init__(); s.rows = []; s.cell = None; s.span = {}; s.href = None; s.intable = 0
    def handle_starttag(s, t, a):
        a = dict(a)
        if t == 'table' and 'waffle' in (a.get('class') or ''): s.intable = 1
        if not s.intable: return
        if t == 'tr': s.rows.append([])
        elif t == 'td' and s.rows:
            s.cell = {'t': '', 'cs': int(a.get('colspan', 1)), 'rs': int(a.get('rowspan', 1))}; s.href = None
        elif t == 'a' and s.cell is not None and a.get('href'): s.cell['href'] = a['href']
        elif t == 'br' and s.cell is not None: s.cell['t'] += '\n'
    def handle_endtag(s, t):
        if t == 'table' and s.intable: s.intable = 0
        if t == 'td' and s.cell is not None: s.rows[-1].append(s.cell); s.cell = None
    def handle_data(s, d):
        if s.cell is not None: s.cell['t'] += d
def grid(sid, gid):
    p = P(); p.feed(get('https://docs.google.com/spreadsheets/d/%s/htmlview/sheet?headers=false&gid=%s' % (sid, gid)))
    out, pend = [], {}  # pend[(r,c)] = filled by a rowspan from above
    for r, row in enumerate(p.rows):
        line, c = [], 0
        for cell in row:
            while (r, c) in pend: line.append(pend.pop((r, c))); c += 1
            v = cell['t'].strip()
            v = {'t': v, 'href': cell['href']} if cell.get('href') else v
            for dr in range(cell['rs']):
                for dc in range(cell['cs']):
                    if dr == 0: line.append(v if dc == 0 else '')
                    else: pend[(r + dr, c + dc)] = ''
            c += cell['cs']
        while (r, c) in pend: line.append(pend.pop((r, c))); c += 1
        out.append(line)
    return out
def csv_tab(sid, name):
    # every column (hidden ones too) as CSV through the gviz endpoint; types are guessed per column, so use it
    # only for tabs whose columns hold one kind of value each (numbers, or text such as '3 2/3')
    import csv, io, urllib.parse
    return list(csv.reader(io.StringIO(get('https://docs.google.com/spreadsheets/d/%s/gviz/tq?%s' % (sid, urllib.parse.urlencode({'tqx': 'out:csv', 'sheet': name}))))))
if __name__ == '__main__':
    sid, od = sys.argv[1], sys.argv[2]; os.makedirs(od, exist_ok=True)
    only = sys.argv[3:]
    for name, gid in tabs(sid):
        if only and name not in only: continue
        g = grid(sid, gid)
        json.dump(g, open(os.path.join(od, re.sub(r'[^\w.-]+', '_', name) + '.json'), 'w'), ensure_ascii=False)
        print(name, gid, len(g), max((len(r) for r in g), default=0))
