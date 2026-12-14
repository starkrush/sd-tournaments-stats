// Injected by check.py on the real page only (not the /test/ copy). Google Analytics 4 behind a cookie banner for
// UK/European time zones: there nothing is loaded from Google and no cookie is set until the visitor presses Accept. The choice is kept in
// localStorage and can be changed from "Cookie preferences" in the settings (gear) panel.
// Events: page view (not for the page's own auto-reloads), view_tab, select_mode, select_tournament, change_setting,
// open_settings, feedback_open, feedback_send. No player names, free text or other personal data are sent.
(function () {
  var GA = '__GA_ID__', KEY = 'analyticsConsent', RKEY = 'analyticsAutoReload';
  var loaded = false, bar = null;
  function get() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function put(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  // refresh.js sets this flag just before it reloads the page into new results: that reload is not a new visit
  var auto = false;
  try { auto = sessionStorage.getItem(RKEY) === '1'; sessionStorage.removeItem(RKEY); } catch (e) {}

  function where() {  // the page URL without the auto-reload ?v= stamp, so reports are not split by build
    var u = new URL(location.href); u.searchParams.delete('v'); u.hash = ''; return u.toString();
  }
  function load() {
    if (loaded) return; loaded = true;
    window['ga-disable-' + GA] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', GA, { send_page_view: !auto, page_location: where(), section: (location.hash || '#').slice(1) || 'home' });
    var s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA;
    document.head.appendChild(s);
  }
  function unload() {  // after a change to Decline: stop sending and remove the cookies GA set
    window['ga-disable-' + GA] = true;
    var host = location.hostname, doms = ['', host, '.' + host, '.' + host.split('.').slice(-2).join('.')];
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (/^_ga/.test(n)) doms.forEach(function (d) { document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=' + d : ''); });
    });
  }
  function ev(name, p) { if (loaded && !window['ga-disable-' + GA] && window.gtag) gtag('event', name, p || {}); }

  var css = document.createElement('style');
  css.textContent =
    '.ck-bar{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:10000;width:min(560px,calc(100% - 28px));box-sizing:border-box;' +
    'display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:14px 16px;border:1px solid var(--line,#c9d1e0);border-radius:14px;' +
    'background:var(--surface,#fff);color:var(--ink,#131a2c);box-shadow:0 12px 36px rgba(0,0,0,.28);font:14px/1.45 var(--font-body,system-ui,sans-serif)}' +
    '.ck-bar p{margin:0;flex:1 1 260px}' +
    '.ck-bar .ck-b{display:flex;gap:8px;margin-left:auto}' +
    '.ck-bar button{min-height:40px;padding:6px 16px;border-radius:999px;border:1px solid var(--line,#c9d1e0);background:transparent;color:inherit;' +
    'font:600 14px var(--font-body,system-ui,sans-serif);cursor:pointer}' +
    '.ck-bar button.ck-yes{background:var(--accent,#e0a21b);border-color:var(--accent,#e0a21b);color:#131a2c}' +
    '.ck-bar button:focus-visible,.ck-pref:focus-visible{outline:2px solid var(--accent,#e0a21b);outline-offset:2px}' +
    '.ck-pref{min-height:36px;padding:4px 12px;border-radius:999px;border:1px solid var(--line,#c9d1e0);background:transparent;color:inherit;font:inherit;cursor:pointer}' +
    '@media (max-width:520px){.ck-bar{bottom:0;width:100%;border-radius:14px 14px 0 0}.ck-bar .ck-b{width:100%}.ck-bar .ck-b button{flex:1}}';
  document.head.appendChild(css);

  function hide() { if (bar) { bar.remove(); bar = null; } }
  function show() {
    if (bar) return;
    bar = document.createElement('div');
    bar.className = 'ck-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Cookie choice');
    var cur = get();
    bar.innerHTML = '<p>May we use Google Analytics cookies to count visits and see which parts of this page get used? ' +
      'Nothing personal is sent.' + (cur ? ' <span style="color:var(--muted,#586280)">(Now: ' + (cur === 'yes' ? 'accepted' : 'declined') + ')</span>' : '') + '</p>' +
      '<div class="ck-b"><button type="button" class="ck-no">Decline</button><button type="button" class="ck-yes">Accept</button></div>';
    bar.querySelector('.ck-yes').onclick = function () { put('yes'); hide(); load(); };
    bar.querySelector('.ck-no').onclick = function () { var was = get(); put('no'); hide(); if (was === 'yes' || loaded) unload(); };
    document.body.appendChild(bar);
  }

  function addPref() {  // "Cookie preferences" in the gear panel
    var sets = document.getElementById('sets');
    if (!sets || document.getElementById('ck-pref')) return;
    var w = document.createElement('span'); w.className = 'fmt';
    w.innerHTML = '<span class="fmt-l">Cookies</span><button type="button" class="ck-pref" id="ck-pref">Cookie preferences</button>';
    w.querySelector('button').onclick = show;
    sets.appendChild(w);
  }

  // Event tracking, by delegation so it keeps working as the page re-renders its views
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : e.target.parentElement; if (!t) return;
    var a = t.closest('nav.tabs a, nav.tabs button');
    if (a) { var arch = !!a.closest('#arch-tabs'); ev('view_tab', { tab: (a.getAttribute('href') || '').replace('#', '') || a.textContent.trim().slice(0, 40), tab_name: a.textContent.trim().slice(0, 40), area: arch ? 'archive' : 'live' }); return; }
    var m = t.closest('#mode-s button[data-m]');
    if (m) { ev('select_mode', { mode: m.getAttribute('data-m') }); return; }
    var f = t.closest('#fmt-s button[data-f]');
    if (f) { ev('change_setting', { setting: 'format', value: f.getAttribute('data-f') }); return; }
    var z = t.closest('#tz-seg button[data-v]');
    if (z) { ev('change_setting', { setting: 'time_zone', value: z.getAttribute('data-v') }); return; }
    var g = t.closest('#gear');
    if (g) { if (g.getAttribute('aria-expanded') !== 'true') ev('open_settings'); return; }
    if (t.closest('.fb-btn')) ev('feedback_open');
  }, true);
  document.addEventListener('change', function (e) {
    var s = e.target;
    if (s && s.id === 'tsel-s') { var o = s.options[s.selectedIndex]; ev('select_tournament', { tournament: o ? o.text.trim().slice(0, 60) : s.value }); }
  }, true);
  document.addEventListener('submit', function (e) { if (e.target.closest && e.target.closest('.fb-dlg')) ev('feedback_send'); }, true);

  // The banner is asked only where the device is set to a UK/European time zone (GitHub Pages cannot tell the country);
  // elsewhere GA loads straight away. An unknown time zone gets the banner, to be safe.
  function europe() {
    var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    if (!tz) return true;
    return /^(Europe\/|GB|Eire|WET|CET|MET|EET)/.test(tz) ||
      /^(Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe|Faeroe)|Asia\/(Nicosia|Famagusta)|Arctic\/Longyearbyen)$/.test(tz);
  }
  function start() {
    addPref();
    var c = get();
    if (c === 'yes' || (!c && !europe())) load(); else if (c !== 'no') show();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
