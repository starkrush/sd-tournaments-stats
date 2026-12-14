// Injected by check.py when sync/config.json has "feedback_url". No login: posts to the owner's Apps Script web app.
// Uses the page's theme variables (--surface, --ink, --line, --muted, --accent), so it follows light and dark mode.
(function () {
  var URL_ = '__FEEDBACK_URL__', KEY = 'avalonFeedbackTimes', MAX = 2000;
  var css = document.createElement('style');
  css.textContent =
    '.fb-btn{position:fixed;left:14px;bottom:14px;z-index:9999;display:flex;align-items:center;gap:7px;padding:8px 14px;border-radius:999px;' +
    'border:1px solid var(--line,#c9d1e0);background:var(--surface,#fff);color:var(--ink,#131a2c);font:600 14px var(--font-body,system-ui,sans-serif);' +
    'box-shadow:0 4px 14px rgba(0,0,0,.18);cursor:pointer;transition:transform .15s ease,box-shadow .15s ease}' +
    '.fb-btn:hover{transform:translateY(-1px);box-shadow:0 6px 18px rgba(0,0,0,.24)}' +
    '.fb-btn:focus-visible,.fb-x:focus-visible,.fb-send:focus-visible{outline:2px solid var(--accent,#e0a21b);outline-offset:2px}' +
    '.fb-dlg{width:min(440px,calc(100% - 28px));max-width:none;padding:0;border:1px solid var(--line,#c9d1e0);border-radius:16px;' +
    'background:var(--surface,#fff);color:var(--ink,#131a2c);box-shadow:0 24px 60px rgba(0,0,0,.35);font:15px/1.45 var(--font-body,system-ui,sans-serif);' +
    'opacity:0;transform:translateY(14px) scale(.97);transition:opacity .2s ease,transform .2s cubic-bezier(.2,.8,.2,1)}' +
    '.fb-dlg.fb-on{opacity:1;transform:none}' +
    '.fb-dlg::backdrop{background:rgba(8,12,24,0);transition:background .2s ease}' +
    '.fb-dlg.fb-on::backdrop{background:rgba(8,12,24,.45)}' +
    '.fb-in{position:relative;padding:20px 20px 18px}' +
    '.fb-h{margin:0 36px 4px 0;font:700 18px var(--font-display,system-ui,sans-serif)}' +
    '.fb-sub{margin:0 0 12px;color:var(--muted,#586280);font-size:13.5px}' +
    '.fb-x{position:absolute;top:12px;right:12px;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:999px;' +
    'background:transparent;color:var(--muted,#586280);font-size:22px;line-height:1;cursor:pointer;transition:background .15s,color .15s}' +
    '.fb-x:hover{background:var(--surface-2,#e2e7f0);color:var(--ink,#131a2c)}' +
    '.fb-ta{display:block;box-sizing:border-box;width:100%;min-height:130px;padding:11px 12px;border:1px solid var(--line,#c9d1e0);border-radius:10px;' +
    'background:var(--bg,#eceff5);color:var(--ink,#131a2c);font:inherit;resize:vertical;transition:border-color .15s,box-shadow .15s}' +
    '.fb-ta::placeholder{color:var(--muted,#586280)}' +
    '.fb-ta:focus{outline:none;border-color:var(--accent,#e0a21b);box-shadow:0 0 0 3px rgba(224,162,27,.25)}' +
    '.fb-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px}' +
    '.fb-msg{color:var(--muted,#586280);font-size:13px;min-height:1.2em}' +
    '.fb-send{padding:9px 20px;border:0;border-radius:10px;background:var(--accent,#e0a21b);color:var(--accent-ink,#251800);' +
    'font:700 14px var(--font-body,system-ui,sans-serif);cursor:pointer;transition:filter .15s,opacity .15s}' +
    '.fb-send:hover{filter:brightness(1.07)}.fb-send:disabled{opacity:.5;cursor:default;filter:none}' +
    '.fb-hp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}' +
    '.fb-done{display:none;text-align:center;padding:18px 0 8px}.fb-done b{display:block;font:700 18px var(--font-display,system-ui,sans-serif);margin:6px 0 2px}' +
    '.fb-tick{width:44px;height:44px;margin:0 auto;border-radius:999px;display:grid;place-items:center;background:var(--accent,#e0a21b);color:var(--accent-ink,#251800);font-size:24px}' +
    '.fb-dlg.fb-sent .fb-form{display:none}.fb-dlg.fb-sent .fb-done{display:block}' +
    '@media (prefers-reduced-motion:reduce){.fb-dlg,.fb-dlg::backdrop,.fb-btn{transition:none}}';
  document.head.appendChild(css);

  var b = document.createElement('button');
  b.type = 'button'; b.className = 'fb-btn'; b.innerHTML = '<span aria-hidden="true">✎</span>Feedback';
  b.title = 'Suggest a change or report a problem';
  var dl = document.createElement('dialog');
  dl.className = 'fb-dlg'; dl.setAttribute('aria-labelledby', 'fb-h');
  dl.innerHTML = '<div class="fb-in">' +
    '<button type="button" class="fb-x" aria-label="Close">×</button>' +
    '<form class="fb-form" novalidate>' +
    '<h2 class="fb-h" id="fb-h">Feedback</h2><p class="fb-sub">Ideas, problems, anything you\'d change.</p>' +
    '<textarea class="fb-ta" name="message" maxlength="' + MAX + '" placeholder="Type here…" aria-label="Your feedback"></textarea>' +
    '<input class="fb-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
    '<div class="fb-row"><span class="fb-msg" role="status"></span><button type="submit" class="fb-send">Send</button></div></form>' +
    '<div class="fb-done"><div class="fb-tick" aria-hidden="true">✓</div><b>Thanks!</b><span class="fb-sub">Your feedback was sent.</span></div></div>';
  document.body.appendChild(b); document.body.appendChild(dl);

  var f = dl.querySelector('form'), ta = f.querySelector('textarea'), msg = dl.querySelector('.fb-msg'),
      send = dl.querySelector('.fb-send'), timer = 0;
  function open() {
    clearTimeout(timer); dl.classList.remove('fb-sent'); msg.textContent = ''; send.disabled = false;
    if (dl.showModal) dl.showModal(); else dl.setAttribute('open', '');
    requestAnimationFrame(function () { requestAnimationFrame(function () { dl.classList.add('fb-on'); }); });
    ta.focus();
  }
  function close() {
    if (!dl.open) return;
    dl.classList.remove('fb-on'); clearTimeout(timer);
    timer = setTimeout(function () { dl.close ? dl.close() : dl.removeAttribute('open'); }, 200);
  }
  b.onclick = open;
  dl.querySelector('.fb-x').onclick = close;
  dl.addEventListener('cancel', function (e) { e.preventDefault(); close(); });          // Esc animates out too
  dl.addEventListener('click', function (e) { if (e.target === dl) close(); });        // click on the backdrop
  ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) f.requestSubmit ? f.requestSubmit() : send.click(); });
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var text = ta.value.trim().slice(0, MAX);
    if (text.length < 3) { msg.textContent = 'Write a few words first.'; ta.focus(); return; }
    var t = Date.now(), times = [];
    try { times = JSON.parse(localStorage.getItem(KEY) || '[]').filter(function (x) { return t - x < 600000; }); } catch (e) {}
    if (times.length >= 3) { msg.textContent = 'You\'ve sent a few already. Try again in a few minutes.'; return; }
    send.disabled = true; msg.textContent = 'Sending…';
    fetch(URL_, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ message: text, website: f.website.value, page: location.pathname }) })
      .then(function () {
        times.push(t); try { localStorage.setItem(KEY, JSON.stringify(times)); } catch (e) {}
        ta.value = ''; dl.classList.add('fb-sent'); timer = setTimeout(close, 2200);
      }, function () { send.disabled = false; msg.textContent = 'Couldn\'t send. Check your connection and try again.'; });
  });
})();
