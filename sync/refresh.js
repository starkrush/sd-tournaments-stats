// Injected into the built page by check.py. __VER__ = this build's version, __AUTO__ = auto-reload on/off.
(function () {
  var V = '__VER__', AUTO = __AUTO__, API = 'https://api.github.com/repos/starkrush/sd-tournaments-stats/actions';
  var b = document.createElement('button'), ic = document.createElement('span'), tx = document.createElement('span');
  b.type = 'button'; b.title = 'Load the newest results';
  b.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:9999;display:flex;gap:7px;align-items:center;padding:8px 14px;border-radius:999px;' +
    'border:1px solid #c9ced8;background:#fff;color:#111827;font:600 14px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.15);cursor:pointer';
  ic.textContent = '↻'; ic.style.cssText = 'display:inline-block;font-size:16px;line-height:1';
  tx.textContent = 'Refresh now'; b.appendChild(ic); b.appendChild(tx); document.body.appendChild(b);
  var st = document.createElement('style'); st.textContent = '@keyframes rfspin{to{transform:rotate(360deg)}}'; document.head.appendChild(st);
  var busy = false, timer = null;
  function spin(on) { ic.style.animation = on ? 'rfspin 1s linear infinite' : ''; }
  function say(t, ms) { tx.textContent = t; clearTimeout(timer); if (ms) timer = setTimeout(function () { tx.textContent = 'Refresh now'; }, ms); }
  function ver() { return fetch('ver.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }); }
  function go(v) {
    var u = new URL(location.href); if (u.searchParams.get('v') === v) return false;
    u.searchParams.set('v', v); location.replace(u.toString()); return true;
  }
  function getj(u) { return fetch(u, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); }
  // Is a publish under way? The sync's "deploy" job (or the end of its "watch" job) runs only when a new game was found.
  function publishing() {
    return getj(API + '/runs?status=in_progress&per_page=3').then(function (j) {
      var runs = (j.workflow_runs || []).filter(function (r) { return r.name === 'sync'; });
      if (!runs.length) return { watching: false };
      return Promise.all(runs.map(function (r) { return getj(r.jobs_url); })).then(function (all) {
        var out = { watching: true };
        all.forEach(function (js) {
          (js.jobs || []).forEach(function (jb) {
            var up = (jb.steps || []).some(function (s) { return /upload-pages-artifact/.test(s.name) && s.status !== 'completed' && s.status !== 'queued' && s.status !== 'pending'; });
            if ((jb.name === 'deploy' && jb.status !== 'completed') || (jb.name === 'watch' && up)) out.since = Date.parse(jb.started_at || jb.created_at || Date.now());
          });
        });
        return out;
      });
    });
  }
  function wait(t0) {
    // a publish takes about 30 seconds from the sheet check to the page; count down from when it started
    var left = Math.max(3, Math.round(35 - (Date.now() - t0) / 1000));
    say('Publishing new results… about ' + left + ' s');
    ver().then(function (j) {
      if (j.v && j.v !== V && go(j.v)) return;
      if (Date.now() - t0 > 180000) { busy = false; spin(false); return say('Still publishing, try again shortly', 5000); }
      setTimeout(function () { wait(t0); }, 4000);
    }).catch(function () { setTimeout(function () { wait(t0); }, 4000); });
  }
  b.onclick = function () {
    if (busy) return; busy = true; spin(true); say('Checking…');
    ver().then(function (j) {
      if (j.v && j.v !== V && go(j.v)) { say('Loading new results…'); return; }
      return publishing().then(function (p) {
        if (p.since) return wait(p.since);
        busy = false; spin(false);
        say(p.watching ? 'Nothing to refresh yet. The sheet is checked every minute' : 'Nothing to refresh', 4000);
      }, function () { busy = false; spin(false); say('Nothing to refresh', 4000); });
    }).catch(function () { location.reload(); });
  };
  if (AUTO) {
    var c = function () { ver().then(function (j) { if (j.v && j.v !== V) go(j.v); }).catch(function () {}); };
    setInterval(function () { if (!document.hidden && !busy) c(); }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) c(); });
  }
})();
