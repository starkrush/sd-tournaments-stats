# Builds page/index.html: the live page copy (page/base.html) plus the archive add-on.
# usage: python3 -I assemble.py <workdir> [base.html] [out.html] [--keep-title] [--cur N] [--live]
#   with --keep-title the live page's own <title> and description are kept (use this for the public page)
#   --cur N: the live page's tournament (sync/config.json "tournament"); --live: it is still being played.
#   They override archive.json's own "cur"/"live", so the add-on always matches the page it is wrapped around.
import sys, json
def opt(name): return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else None
args = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith('--') and sys.argv[i - 1] != '--cur']
W = args[0] if args else '.'
BASE = args[1] if len(args) > 1 else W + '/page/base.html'
OUT = args[2] if len(args) > 2 else W + '/page/index.html'
b = open(BASE).read()
a = open(W + '/addon.html').read()
data = open(W + '/archive.json').read()
if opt('--cur'):
    dj = json.loads(data); dj['cur'] = int(opt('--cur')); dj['live'] = '--live' in sys.argv
    data = json.dumps(dj, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
hl = open(W + '/head_lines.txt').read()
if '--keep-title' not in sys.argv:
    lines = b.split('\n'); lines[5:7] = hl.rstrip('\n').split('\n'); b = '\n'.join(lines)
hook_from = "    T = d; srcNote = note;\n"
assert b.count(hook_from) == 1
b = b.replace(hook_from, hook_from + "    window.__live14 = d; try { window.dispatchEvent(new Event('live14')); } catch (e) {}\n")
# reference lines on the #14 odds history (drawn by the add-on when the chart shows the chance of 1st)
h1 = "    xTicks(svg, hs, X, w, h - 8, iw);\n    var ends = [], gap"
assert b.count(h1) == 1
b = b.replace(h1, "    if (key === 'p1' && window.__refLines) window.__refLines(svg, hs, X, Y, m, iw, svgEl, true);\n" + h1)
h2 = "      xTicks(svg, hs, X, pw, ph - 6, iw);\n      if (!own) {"
assert b.count(h2) == 1
b = b.replace(h2, "      if (key === 'p1' && window.__refLines) window.__refLines(svg, hs, X, Y, m, iw, svgEl, false, ymax);\n" + h2)
# the #14 odds history and its line colours, for the add-on's comparison with past champions
h4 = "  HIST_SEED.forEach(function (x) { addSnap(x, true); });\n"
assert b.count(h4) == 1
b = b.replace(h4, h4 + "  window.__hist14 = function () { return { h: histList(), col: HCOL.slice(), dash: TDASH.slice() }; };\n")
# #14 draft rounds (the drafter sheet baked into the live page), for the player profile
h5 = "  var GKEY = 'avalon-games-v1'"
assert b.count(h5) == 1
b = b.replace(h5, "  window.__draft14 = DRAFT;\n" + h5)
h3 = "    tw.appendChild(meth);\n  }"
assert b.count(h3) == 1
b = b.replace(h3, "    tw.appendChild(meth);\n    if (window.__refNote && hMetric === 'p1') { var rn = document.createElement('p'); rn.className = 'hint'; rn.textContent = window.__refNote(); tw.insertBefore(rn, tb); }\n  }")
st, rest = a.split('</style>', 1); st += '</style>\n'
mk, sc = rest.split('<script>', 1); sc = '<script>' + sc
sc = sc.replace('__ARCHIVE__', data)
# Secret Hitler (the gear menu's game switch): when archive/sh.json exists, its data and archive/sh/ui.js go into sh.js next to the
# page, which the page loads only when the switch is on Secret Hitler or Both. Without sh.json the switch stays hidden.
import os, hashlib
if os.path.exists(W + '/sh.json') and os.path.exists(W + '/sh/ui.js'):
    shj = json.dumps(json.load(open(W + '/sh.json')), ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    shs = '/* Secret Hitler tournaments: data (archive/sh.json) and views (archive/sh/ui.js) */\nwindow.__SHDATA = ' + shj + ';\n' + open(W + '/sh/ui.js').read()
    open(os.path.join(os.path.dirname(os.path.abspath(OUT)), 'sh.js'), 'w').write(shs)
    sc = '<script>window.__SHSRC = "sh.js?v=' + hashlib.sha1(shs.encode()).hexdigest()[:12] + '";</script>\n' + sc
assert b.count('</head>') == 1 and b.count('</header>') == 1 and b.count('\n</body>') == 1
b = b.replace('</head>', st + '</head>').replace('</header>', '</header>\n' + mk.strip() + '\n', 1).replace('\n</body>', '\n' + sc + '\n</body>')
open(OUT, 'w').write(b)
print(len(b))
