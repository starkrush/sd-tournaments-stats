# Builds this branch's page into a folder for the dev preview at /dev/ (run by pages.yml on main, from a checkout of sh-dev).
# Offline: no sheet is downloaded. It assembles page/index.html with the archive add-on (archive/assemble.py, which may
# also write extra files such as sh.js next to the page), then adds the page-refresh script, a DEV PREVIEW banner and
# noindex, and keeps the preview's saved settings apart from the live page's (same origin). No analytics, no feedback.
# usage: python3 -I sync/build_dev.py <out dir>
import hashlib, json, os, re, subprocess, sys, time
S = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(S); OUT = os.path.abspath(sys.argv[1])
os.makedirs(OUT, exist_ok=True); pub = os.path.join(OUT, 'index.html')
cfg = json.load(open(os.path.join(S, 'config.json')))
subprocess.check_call([sys.executable, '-I', os.path.join(REPO, 'archive', 'assemble.py'), os.path.join(REPO, 'archive'),
                       os.path.join(REPO, 'page', 'index.html'), pub, '--keep-title', '--cur', str(int(cfg.get('tournament') or 0))],
                      stdout=subprocess.DEVNULL)
h = open(pub, encoding='utf-8').read()
ver = hashlib.sha1(h.encode()).hexdigest()[:12]
m = re.search(r'"updated":(\d{12,})', h)
at = int(m.group(1)) if m else int(time.time() * 1000)
js = (open(os.path.join(S, 'refresh.js'), encoding='utf-8').read().replace('__VER__', ver).replace('__AUTO__', 'true')
      .replace('__AT__', str(at)).replace('__ACTIVE__', 'false'))
br = os.popen('git -C "%s" log -1 --format=%%h 2>/dev/null' % REPO).read().strip()
poll = ('<script>\n' + js + '</script>\n'
        "<div style='position:fixed;left:0;right:0;top:0;z-index:9998;background:#7c3aed;color:#fff;text-align:center;"
        "font:700 13px system-ui,sans-serif;padding:4px;pointer-events:none'>DEV PREVIEW (sh-dev %s): not the live page</div>\n" % br)
h = h.replace('<head>', '<head>\n<meta name="robots" content="noindex">', 1)
# the preview shares the site's origin, so keep its saved state apart from the real page's
for k in ("'werewolf-odds-v4'", "'werewolf-odds-hist-v1'", "'werewolf-odds-cmp'", "'avalon-games-v1'", "'sd-game'"):
    h = h.replace(k, k[:1] + 'dev-' + k[1:])
assert h.count('\n</body>') == 1
open(pub, 'w', encoding='utf-8').write(h.replace('\n</body>', '\n' + poll + '</body>'))
json.dump({'v': ver, 'g': json.load(open(os.path.join(S, 'last.json')))['g']}, open(os.path.join(OUT, 'ver.json'), 'w'))
print('built', OUT)
