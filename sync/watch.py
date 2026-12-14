# Watch loop run by .github/workflows/sync.yml: checks every channel's sheet once a minute for up to ~55 minutes.
# Channels: the real page (repo root, when sync/config.json "active" is true) and, when "test_sheet_id" is set,
# a test copy under test/ that is served at /test/. On a new game it rebuilds, commits and builds site/ for Pages.
# usage: python -I sync/watch.py [--force]   (--force: rebuild the site once without waiting for a new game)
import json, os, shutil, subprocess, sys, time, urllib.request
S = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(S)
force = '--force' in sys.argv
cfg = json.load(open(os.path.join(S, 'config.json')))
real = ('', cfg['sheet_id']); chans = []
if cfg.get('active') or force: chans.append(real)
if cfg.get('test_sheet_id'): chans.append(('test', cfg['test_sheet_id']))
def out(k, v):
    if os.environ.get('GITHUB_OUTPUT'): open(os.environ['GITHUB_OUTPUT'], 'a').write('%s=%s\n' % (k, v))
def check(name, sid, *extra):
    x = '/tmp/sheet-%s.xlsx' % (name or 'real')
    for i in range(3):
        try:
            with urllib.request.urlopen('https://docs.google.com/spreadsheets/d/%s/export?format=xlsx' % sid, timeout=60) as r, open(x, 'wb') as f: f.write(r.read())
            break
        except Exception as e:
            print('download failed (%s): %s' % (name or 'real', e)); time.sleep(5)
    else: return None
    try:
        o = json.loads(subprocess.check_output([sys.executable, '-I', os.path.join(S, 'check.py'), x, '--root', os.path.join(REPO, name), *extra]))
    except subprocess.CalledProcessError as e:
        print('check failed (%s): %s' % (name or 'real', e)); return None
    print(time.strftime('%H:%M:%S'), name or 'real', json.dumps(o)); return o
if not chans: print('Paused: "active" is false and no test sheet is set.'); sys.exit()
end = time.time() + 55 * 60; deploy = again = False
while True:
    res = {n: check(n, sid, *(['--force'] if force else [])) for n, sid in chans}
    acts = {n: (o or {}).get('action') for n, o in res.items()}
    if any(a in ('publish', 'rebuild') for a in acts.values()):
        deploy = True; again = not force and 'publish' in acts.values(); break
    if all(a == 'done' for a in acts.values()): print('All games done.'); break
    if all(o and not o['due'] and not o['partial'] and (o.get('nextAt') or 0) - time.time() > 3900 for o in res.values() if o and o['action'] != 'done'):
        print('Next game is over an hour away; stopping until the next hourly run.'); break
    if force or time.time() > end: break
    time.sleep(60)
if deploy:
    # Pages gets one site: the real page at the root, the test copy (if any) at /test/
    if not os.path.exists(os.path.join(REPO, 'site', 'index.html')): check('', real[1], '--force')
    if cfg.get('test_sheet_id'):
        if not os.path.exists(os.path.join(REPO, 'test', 'site', 'index.html')): check('test', cfg['test_sheet_id'], '--force')
        shutil.copytree(os.path.join(REPO, 'test', 'site'), os.path.join(REPO, 'site', 'test'), dirs_exist_ok=True)
    g = lambda *a: subprocess.check_call(['git', '-C', REPO, *a])
    g('add', 'sync/last.json', 'page', 'archive'); os.path.isdir(os.path.join(REPO, 'test')) and g('add', 'test/sync/last.json', 'test/page')
    if subprocess.call(['git', '-C', REPO, 'diff', '--cached', '--quiet']):
        g('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
          'commit', '-q', '-m', 'Sync: ' + (', '.join('%s game %s' % (n or 'page', o['lastDone']) for n, o in res.items() if o and o['action'] == 'publish') or 'rebuild (page and archive)'))
        g('-c', 'rebase.autoStash=true', 'pull', '-q', '--rebase', '-X', 'theirs')
        g('push', '-q')
    out('deploy', 'true')
    if again: out('again', 'true')
