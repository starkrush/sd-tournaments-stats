# Pages serves one site: the Avalon page at the root (built from main by sync.yml) and the Secret Hitler
# dev preview at /dev/ (built from the sh-dev branch by pages.yml). Every deploy replaces the whole site,
# so each workflow builds its own part and copies the other part from the live site before uploading.
# usage: python3 -I sync/pages_merge.py <site dir> --own root|dev [--base URL]
#   --own root: site/ holds a fresh root build; the live /dev/ files are copied into site/dev/ (if there is a live /dev/).
#   --own dev:  site/dev/ holds a fresh dev build; the live root files (index.html, ver.json, test/...) are copied into site/.
# Each part lists its files in its own files.json, which is how the other workflow knows what to copy.
# A root copy that fails stops the run (so the dev workflow can never deploy a site without the Avalon page).
import json, os, sys, time, urllib.request
SITE = sys.argv[1]; own = sys.argv[sys.argv.index('--own') + 1]
assert own in ('root', 'dev')
repo = os.environ.get('GITHUB_REPOSITORY', 'starkrush/sd-tournaments-stats')
base = sys.argv[sys.argv.index('--base') + 1] if '--base' in sys.argv else 'https://%s.github.io/%s/' % (repo.split('/')[0].lower(), repo.split('/')[1])
ROOT_FALLBACK = ['index.html', 'ver.json', 'test/index.html', 'test/ver.json']

def listing(d, skip_dev):
    out = []
    for dp, dn, fn in os.walk(d):
        rel = os.path.relpath(dp, d).replace(os.sep, '/')
        if skip_dev and (rel == 'dev' or rel.startswith('dev/')): continue
        out += [f if rel == '.' else rel + '/' + f for f in fn if f not in ('files.json', '.nojekyll')]
    return sorted(out)

def get(url):
    last = None
    for i in range(3):
        try:
            with urllib.request.urlopen(url + ('&' if '?' in url else '?') + 't=%d' % (time.time() * 1000), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            last = e
        except Exception as e:
            last = e
        time.sleep(5)
    raise RuntimeError('%s: %s' % (url, last))

def copy(prefix, dest, required):
    m = get(base + prefix + 'files.json')
    files = json.loads(m) if m else (ROOT_FALLBACK if prefix == '' else [])
    if prefix == 'dev/' and not m:
        print('no live dev preview to keep'); return
    n = 0
    for f in files:
        if prefix == '' and (f == 'dev' or f.startswith('dev/')): continue
        b = get(base + prefix + f)
        if b is None:
            if f in required: raise SystemExit('live %s%s is missing; not deploying' % (prefix, f))
            continue
        p = os.path.join(dest, *f.split('/')); os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, 'wb').write(b); n += 1
    if m: open(os.path.join(dest, 'files.json'), 'wb').write(m)
    os.makedirs(dest, exist_ok=True); open(os.path.join(dest, '.nojekyll'), 'w').close()
    print('kept %d live file(s) from /%s' % (n, prefix))

if own == 'root':
    assert os.path.exists(os.path.join(SITE, 'index.html'))
    json.dump(listing(SITE, True), open(os.path.join(SITE, 'files.json'), 'w'))
    try:
        copy('dev/', os.path.join(SITE, 'dev'), ())
    except Exception as e:
        print('could not keep the dev preview (%s); deploying without it' % e)
else:
    D = os.path.join(SITE, 'dev')
    assert os.path.exists(os.path.join(D, 'index.html'))
    json.dump(listing(D, False), open(os.path.join(D, 'files.json'), 'w'))
    copy('', SITE, ('index.html',))
    open(os.path.join(SITE, '.nojekyll'), 'w').close()
