# Bakes the latest sheet copy (and, if given, a new odds snapshot) into the page, so signed-out viewers see it.
# usage: python3 -I reseed.py index.html parsed.json [snap.json]
import json, sys
page, parsed = sys.argv[1], sys.argv[2]
h = open(page, encoding='utf-8').read()
def js(o): return json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
d = json.load(open(parsed, encoding='utf-8'))
a = h.index('  var SEED = '); b = h.index('\n', a)
h = h[:a] + '  var SEED = ' + js(d) + ';' + h[b:]
if len(sys.argv) > 3:
    s = json.load(open(sys.argv[3], encoding='utf-8')); s.pop('left', None)
    a = h.index('  var HIST_SEED = '); b = h.index('\n', a)
    hist = json.loads(h[a + len('  var HIST_SEED = '):b].rstrip().rstrip(';'))
    hist = [x for x in hist if x['g'] != s['g']] + [s]; hist.sort(key=lambda x: x['g'])
    h = h[:a] + '  var HIST_SEED = ' + js(hist) + ';' + h[b:]
open(page, 'w', encoding='utf-8').write(h)
# the tab sources hold the same SEED line, which tools/build.py copies into the page: keep them in step
import os
for src in [os.path.join(os.path.dirname(os.path.abspath(page)), 'tabs.js')]:
    if os.path.exists(src):
        t = open(src, encoding='utf-8').read()
        a = t.index('  var SEED = '); b = t.index('\n', a)
        t = t[:a] + '  var SEED = ' + js(d) + ';' + t[b:]
        open(src, 'w', encoding='utf-8').write(t)
print('seeded', d.get('updated'), 'hist' if len(sys.argv) > 3 else '')
