# One sync check, run by .github/workflows/sync.yml (or by hand).
# usage: python3 -I sync/check.py <sheet.xlsx> [--force]
# Prints one JSON line. action "publish": a new game is in, page/index.html was rebaked and site/ rebuilt.
# action "wait"/"done": nothing new, nothing written. --force rebuilds site/ from the current page anyway.
import json, os, subprocess, sys, hashlib, time
S = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(S); x = sys.argv[1]; force = '--force' in sys.argv
# --root DIR: keep this channel's state (sync/last.json, page/, site/) under DIR instead of the repo root (used by the test copy)
R = sys.argv[sys.argv.index('--root') + 1] if '--root' in sys.argv else REPO
test = os.path.abspath(R) != os.path.abspath(REPO)
def p(*a): return os.path.join(R, *a)
T = p('sync')
st = json.loads(subprocess.check_output([sys.executable, '-I', os.path.join(S, 'read_sheet.py'), x]))
last = json.load(open(os.path.join(T, 'last.json')))
pts = [round(t['pts'], 3) for t in st['teams']] if st.get('teams') and isinstance(st['teams'][0], dict) else None
out = {'lastDone': st['lastDone'], 'due': st['due'], 'partial': st['partial'], 'nextAt': st.get('nextAt'), 'action': 'wait'}
new = not st['partial'] and st['lastDone'] and (st['lastDone'] > last['g'] or (pts and pts != last.get('pts')))
if new:
    sj = os.path.join(T, 'state.json'); open(sj, 'w').write(json.dumps(st))
    snap = json.loads(subprocess.check_output(['node', os.path.join(S, 'sim.js'), os.path.join(S, 'odds-engine.html'), sj]))
    snap.pop('left', None)
    sf = os.path.join(T, 'snap.json'); open(sf, 'w').write(json.dumps(snap))
    pj = os.path.join(T, 'parsed.json')
    subprocess.check_call(['node', os.path.join(REPO, 'tools', 'run_parse.js'), x, pj])
    subprocess.check_call([sys.executable, '-I', os.path.join(S, 'reseed.py'), p('page', 'index.html'), pj, sf], stdout=subprocess.DEVNULL)
    json.dump({'g': st['lastDone'], 'pts': pts}, open(os.path.join(T, 'last.json'), 'w'))
    out.update(action='publish', g=snap['g'])
if new or force:
    cfg = json.load(open(os.path.join(REPO, 'sync', 'config.json')))
    cur = int(cfg.get('tournament') or 0)
    # the live page's tournament is "in progress" until every game on its sheet is played
    live = bool(cfg.get('active')) and not st.get('complete')
    if not test and cur:
        # bring the past-tournaments archive up to date with this tournament (never from the test copy's sheet)
        try:
            subprocess.check_call([sys.executable, '-I', os.path.join(REPO, 'archive', 'build', 'update.py'), x, '--n', str(cur), '--sheet-id', cfg['sheet_id']]
                                  + (['--global-id', cfg['global_sheet_id']] if cfg.get('global_sheet_id') else []) + (['--live'] if live else []),
                                  stdout=sys.stderr, timeout=600)
        except Exception as e:
            print('archive update failed: %s' % e, file=sys.stderr)
    os.makedirs(p('site'), exist_ok=True); pub = p('site', 'index.html')
    subprocess.check_call([sys.executable, '-I', os.path.join(REPO, 'archive', 'assemble.py'), os.path.join(REPO, 'archive'), p('page', 'index.html'), pub, '--keep-title',
                           '--cur', str(cur), *(['--live'] if live else [])], stdout=subprocess.DEVNULL)
    # version stamp: an open page polls site/ver.json (cache-busted) and reloads itself when this changes,
    # so viewers are not held back by GitHub Pages' 10-minute cache
    h = open(pub, encoding='utf-8').read()
    ver = hashlib.sha1(h.encode()).hexdigest()[:12]
    auto = not (test and cfg.get('test_autoreload') is False)
    import re
    m = re.search(r'"updated":(\d{12,})', h)
    at = int(m.group(1)) if m else int(time.time() * 1000)
    active = bool(cfg.get('test_sheet_id')) if test else bool(cfg.get('active'))
    js = (open(os.path.join(S, 'refresh.js'), encoding='utf-8').read().replace('__VER__', ver).replace('__AUTO__', 'true' if auto else 'false')
          .replace('__AT__', str(at)).replace('__ACTIVE__', 'true' if active else 'false'))
    poll = '<script>\n' + js + '</script>\n'
    if cfg.get('feedback_url'):
        poll += '<script>\n' + open(os.path.join(S, 'feedback.js'), encoding='utf-8').read().replace('__FEEDBACK_URL__', cfg['feedback_url']) + '</script>\n'
    if test:
        poll += ("<div style='position:fixed;left:0;right:0;top:0;z-index:9998;background:#b91c1c;color:#fff;text-align:center;"
                 "font:700 13px system-ui,sans-serif;padding:4px'>TEST COPY: fed from a test copy of the sheet, not the real page</div>\n")
        h = h.replace('<head>', '<head>\n<meta name="robots" content="noindex">', 1)
        # the test copy shares the site's origin, so keep its saved state apart from the real page's
        for k in ("'werewolf-odds-v4'", "'werewolf-odds-hist-v1'", "'werewolf-odds-cmp'", "'avalon-games-v1'"):
            h = h.replace(k, k[:1] + 'test-' + k[1:])
    else:
        # GoatCounter visit counter on the real page only; skip the page's own auto-reloads (they carry ?v=) so an open tab is not recounted
        poll += ("<script>window.goatcounter={no_onload:/[?&]v=/.test(location.search)}</script>\n"
                 '<script data-goatcounter="https://starkrush.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>\n')
    assert h.count('\n</body>') == 1
    open(pub, 'w', encoding='utf-8').write(h.replace('\n</body>', '\n' + poll + '</body>'))
    json.dump({'v': ver, 'g': json.load(open(os.path.join(T, 'last.json')))['g']}, open(p('site', 'ver.json'), 'w'))
    open(p('site', '.nojekyll'), 'w').close()
    if not new: out['action'] = 'rebuild'
elif not st['due'] and not st.get('nextAt'):
    out['action'] = 'done'
print(json.dumps(out))
