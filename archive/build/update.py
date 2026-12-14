# Brings the archive up to date with the live page's tournament, then repacks archive/archive.json.
# Run by sync/check.py after each synced game (and on a forced rebuild); can also be run by hand.
# usage: python3 -I archive/build/update.py <sheet.xlsx> --n N --sheet-id ID [--live] [--global-id GID] [--sims K]
#   1. norm.py reads the tournament sheet into data/out/tN.json
#   2. when it is finished (no --live): hist.js rebuilds its odds after every game into data/hist/tN.json
#      (while it is played the page has its own odds history, so this is skipped)
#   3. the organisers' global sheet (--global-id, "anyone with the link") is downloaded and gsheet.py makes stats*.json;
#      if the download fails, the last stats*.json are kept
#   4. cross.py makes cross*.json; build_data.py packs archive/archive.json
# A tournament being played (--live) is listed but left out of champions, near misses, players and the aggregates:
# the page adds it from its live data, flagged as in progress.
import json, os, subprocess, sys, time, urllib.request
B = os.path.dirname(os.path.abspath(__file__)); A = os.path.dirname(B); W = os.path.join(A, 'data')
def opt(name, default=None): return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
X = sys.argv[1]; N = int(opt('--n')); SID = opt('--sheet-id'); GID = opt('--global-id'); live = '--live' in sys.argv
SIMS = opt('--sims', '1000000'); PEVIL = '0.578'   # the 6-player spy win rate every past tournament's odds use
PY = [sys.executable, '-I']
def log(*a): print('[archive]', *a, file=sys.stderr, flush=True)
t0 = time.time()
# 1. the tournament sheet
o = subprocess.check_output(PY + [os.path.join(B, 'norm.py'), str(N), X, SID])
d = json.loads(o)
if not any(g.get('winner') for g in d['games']):
    log('no finished game in #%d yet; archive left as it is' % N); sys.exit()
open(os.path.join(W, 'out', 't%d.json' % N), 'wb').write(o)
# 2. odds after every game, once it is finished
hp = os.path.join(W, 'hist', 't%d.json' % N)
if not live:
    subprocess.check_call(['node', os.path.join(B, 'hist.js'), os.path.join(W, 'out', 't%d.json' % N), hp, SIMS, PEVIL], stdout=subprocess.DEVNULL)
elif os.path.exists(hp):
    os.remove(hp)   # a history from an earlier, unfinished parse
# 3. the global sheet
gx = None
if GID:
    gx = '/tmp/global-sheet.xlsx'
    for i in range(3):
        try:
            with urllib.request.urlopen('https://docs.google.com/spreadsheets/d/%s/export?format=xlsx' % GID, timeout=90) as r, open(gx, 'wb') as f: f.write(r.read())
            break
        except Exception as e:
            log('global sheet download failed:', e); time.sleep(5)
    else: gx = None
lv = ['--live', str(N)] if live else []
for f in ('6', '8', 'all'):
    if gx:
        try: subprocess.check_call(PY + [os.path.join(B, 'gsheet.py'), W, gx, f] + lv)
        except subprocess.CalledProcessError as e: log('gsheet.py %s failed (%s); keeping the last stats' % (f, e))
    s = '' if f == '6' else '_' + f
    c = subprocess.check_output(PY + [os.path.join(B, 'cross.py'), W, f, '--cur', str(N)] + lv)
    open(os.path.join(W, 'cross%s.json' % s), 'wb').write(c)
subprocess.check_call(PY + [os.path.join(B, 'build_data.py'), W, os.path.join(A, 'archive.json'), '--cur', str(N)] + lv, stdout=subprocess.DEVNULL)
log('#%d %s, %d games: archive rebuilt in %.0f s' % (N, 'in progress' if live else 'finished', len({g['n'] for g in d['games'] if g.get('winner')}), time.time() - t0))
