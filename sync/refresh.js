// Injected into the built page by check.py. Shows when the data was last updated and when the sheet is next checked,
// and reloads into new results on its own. __VER__ = this build, __AT__ = when its data was read, __ACTIVE__ = sync on.
(function () {
  var V = '__VER__', AT = __AT__, ACTIVE = __ACTIVE__, AUTO = __AUTO__;
  var API = 'https://api.github.com/repos/starkrush/sd-tournaments-stats/actions';
  var b = document.createElement('div'), ic = document.createElement('span'), tx = document.createElement('span');
  b.setAttribute('role', 'status'); b.title = 'Updates load by themselves. Click to check now.';
  b.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:9999;display:flex;gap:7px;align-items:center;padding:7px 13px;border-radius:999px;' +
    'border:1px solid #c9ced8;background:#fff;color:#111827;font:500 13px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.15);cursor:pointer;max-width:calc(100% - 28px)';
  ic.textContent = '↻'; ic.style.cssText = 'display:inline-block;font-size:15px;line-height:1';
  b.appendChild(ic); b.appendChild(tx); document.body.appendChild(b);
  var st = document.createElement('style'); st.textContent = '@keyframes rfspin{to{transform:rotate(360deg)}}'; document.head.appendChild(st);
  // in the viewer's own time zone, or UTC when they picked UTC in Settings (the page's __fmtTime knows which)
  function hm(t) { return window.__fmtTime ? window.__fmtTime(new Date(t)) : new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  var next = null, publishing = false, apiAt = 0, reloading = false;
  function show() {
    ic.style.animation = publishing || reloading ? 'rfspin 1s linear infinite' : '';
    var last = 'Last updated ' + hm(AT);
    if (reloading) tx.textContent = 'Loading new results…';
    else if (publishing) tx.textContent = 'New result found, refreshing… (usually under 30 s)';
    else if (!ACTIVE) tx.textContent = last + ' · auto-updates paused';
    else if (next) tx.textContent = last + ' · next check ' + hm(next);
    else tx.textContent = last;
  }
  function getj(u) { return fetch(u, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); }
  function go(v) {
    var u = new URL(location.href); if (u.searchParams.get('v') === v) return;
    reloading = true; show(); u.searchParams.set('v', v);
    try { sessionStorage.setItem('analyticsAutoReload', '1'); } catch (e) {}  // analytics.js: not a new visit
    location.replace(u.toString());
  }
  function checkVer() { return getj('ver.json?t=' + Date.now()).then(function (j) { if (j.v && j.v !== V && AUTO) go(j.v); }).catch(function () {}); }
  // The sync's watcher checks the sheet about 20 s after it starts and then every minute; a new run starts each hour.
  function checkApi() {
    apiAt = Date.now();
    return getj(API + '/runs?status=in_progress&per_page=3').then(function (j) {
      var runs = (j.workflow_runs || []).filter(function (r) { return r.name === 'sync'; });
      if (!runs.length) { publishing = false; var h = new Date(); h.setMinutes(60, 30, 0); next = +h; return; }
      return Promise.all(runs.map(function (r) { return getj(r.jobs_url); })).then(function (all) {
        publishing = false; var watchStart = null;
        all.forEach(function (js) {
          (js.jobs || []).forEach(function (jb) {
            if (jb.name === 'deploy' && jb.status !== 'completed') publishing = true;
            if (jb.name === 'watch' && jb.status === 'in_progress') {
              var check = (jb.steps || []).filter(function (s) { return /every minute/.test(s.name); })[0];
              if (check && check.status === 'completed') publishing = true;
              else if (check && check.started_at) watchStart = Date.parse(check.started_at);
              else watchStart = Date.parse(jb.started_at);
            }
          });
        });
        if (watchStart) { var k = Math.max(0, Math.ceil((Date.now() - watchStart - 15000) / 60000)); next = watchStart + 15000 + k * 60000; }
      });
    }).catch(function () { next = null; });
  }
  function tick() {
    if (document.hidden) return;
    if (next && Date.now() > next + 5000) next += 60000;   // between API reads, step the minute checks forward
    var p = checkVer();
    if (ACTIVE && Date.now() - apiAt > (publishing ? 20000 : 120000)) p = p.then(checkApi);
    p.then(show);
  }
  b.onclick = function () { apiAt = 0; tick(); };
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('avalon-tz', show);
  setInterval(tick, 15000); show(); tick();
})();
