// Injected by check.py on the real page only (not the /test/ copy). Google Analytics 4, loaded straight away for everyone.
// "Analytics" On/Off in the settings (gear) panel opts this browser out; the choice is kept in localStorage.
// Events: page view (not for the page's own auto-reloads), view_tab, select_mode, select_tournament, change_setting,
// open_settings, feedback_open, feedback_send. No player names, free text or other personal data are sent.
(function () {
  var GA = '__GA_ID__', KEY = 'analyticsConsent', RKEY = 'analyticsAutoReload';
  var loaded = false;
  function get() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function put(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  // refresh.js sets this flag just before it reloads the page into new results: that reload is not a new visit
  var auto = false;
  try { auto = sessionStorage.getItem(RKEY) === '1'; sessionStorage.removeItem(RKEY); } catch (e) {}

  function where() {  // the page URL without the auto-reload ?v= stamp, so reports are not split by build
    var u = new URL(location.href); u.searchParams.delete('v'); u.hash = ''; return u.toString();
  }
  function load() {
    window['ga-disable-' + GA] = false;
    if (loaded) return; loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', GA, { send_page_view: !auto, page_location: where(), section: (location.hash || '#').slice(1) || 'home' });
    var s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA;
    document.head.appendChild(s);
  }
  function unload() {  // after a change to Off: stop sending and remove the cookies GA set
    window['ga-disable-' + GA] = true;
    var host = location.hostname, doms = ['', host, '.' + host, '.' + host.split('.').slice(-2).join('.')];
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (/^_ga/.test(n)) doms.forEach(function (d) { document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=' + d : ''); });
    });
  }
  function ev(name, p) { if (loaded && !window['ga-disable-' + GA] && window.gtag) gtag('event', name, p || {}); }

  function addPref() {  // "Analytics: On / Off" in the gear panel, styled like the panel's other switches
    var sets = document.getElementById('sets');
    if (!sets || document.getElementById('ga-s')) return;
    var w = document.createElement('span'); w.className = 'fmt';
    w.innerHTML = '<span class="fmt-l" id="ga-l">Analytics</span><span class="seg2" role="group" aria-labelledby="ga-l" id="ga-s">' +
      '<button type="button" data-a="yes">On</button><button type="button" data-a="no">Off</button></span>';
    sets.appendChild(w);
    var bs = w.querySelectorAll('button');
    function mark() { var on = get() !== 'no'; bs[0].setAttribute('aria-pressed', on); bs[1].setAttribute('aria-pressed', !on); }
    for (var k = 0; k < bs.length; k++) bs[k].onclick = function () {
      var v = this.getAttribute('data-a'); put(v); mark();
      if (v === 'no') unload(); else load();
    };
    mark();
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

  function start() {
    addPref();
    if (get() !== 'no') load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
