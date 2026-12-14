# One sync check, run by .github/workflows/sync.yml (or by hand).
# usage: python3 -I sync/check.py <sheet.xlsx> [--force]
# Prints one JSON line. action "publish": a new game is in, page/index.html was rebaked and site/ rebuilt.
# action "wait"/"done": nothing new, nothing written. --force rebuilds site/ from the current page anyway.
import json, os, subprocess, sys, hashlib
S = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(S); x = sys.argv[1]; force = '--force' in sys.argv
def p(*a): return os.path.join(R, *a)
st = json.loads(subprocess.check_output([sys.executable, '-I', os.path.join(S, 'read_sheet.py'), x]))
last = json.load(open(os.path.join(S, 'last.json')))
pts = [round(t['pts'], 3) for t in st['teams']] if st.get('teams') and isinstance(st['teams'][0], dict) else None
out = {'lastDone': st['lastDone'], 'due': st['due'], 'partial': st['partial'], 'action': 'wait'}
new = not st['partial'] and st['lastDone'] and (st['lastDone'] > last['g'] or (pts and pts != last.get('pts')))
if new:
    sj = os.path.join(S, 'state.json'); open(sj, 'w').write(json.dumps(st))
    snap = json.loads(subprocess.check_output(['node', os.path.join(S, 'sim.js'), os.path.join(S, 'odds-engine.html'), sj]))
    snap.pop('left', None)
    sf = os.path.join(S, 'snap.json'); open(sf, 'w').write(json.dumps(snap))
    pj = os.path.join(S, 'parsed.json')
    subprocess.check_call(['node', p('tools', 'run_parse.js'), x, pj])
    subprocess.check_call([sys.executable, '-I', os.path.join(S, 'reseed.py'), p('page', 'index.html'), pj, sf], stdout=subprocess.DEVNULL)
    json.dump({'g': st['lastDone'], 'pts': pts}, open(os.path.join(S, 'last.json'), 'w'))
    out.update(action='publish', g=snap['g'])
if new or force:
    os.makedirs(p('site'), exist_ok=True); pub = p('site', 'index.html')
    subprocess.check_call([sys.executable, '-I', p('archive', 'assemble.py'), p('archive'), p('page', 'index.html'), pub, '--keep-title'], stdout=subprocess.DEVNULL)
    # version stamp: an open page polls site/ver.json (cache-busted) and reloads itself when this changes,
    # so viewers are not held back by GitHub Pages' 10-minute cache
    h = open(pub, encoding='utf-8').read()
    ver = hashlib.sha1(h.encode()).hexdigest()[:12]
    poll = ("<script>(function(){var V='%s';function c(){fetch('ver.json?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()})"
            ".then(function(j){if(j.v&&j.v!==V&&new URL(location.href).searchParams.get('v')!==j.v){var u=new URL(location.href);u.searchParams.set('v',j.v);location.replace(u.toString())}}).catch(function(){})}"
            "setInterval(function(){if(!document.hidden)c()},60000);document.addEventListener('visibilitychange',function(){if(!document.hidden)c()})})();</script>\n" % ver)
    assert h.count('\n</body>') == 1
    open(pub, 'w', encoding='utf-8').write(h.replace('\n</body>', '\n' + poll + '</body>'))
    json.dump({'v': ver, 'g': json.load(open(os.path.join(S, 'last.json')))['g']}, open(p('site', 'ver.json'), 'w'))
    open(p('site', '.nojekyll'), 'w').close()
    if not new: out['action'] = 'rebuild'
elif not st['due'] and not st.get('nextAt'):
    out['action'] = 'done'
print(json.dumps(out))
