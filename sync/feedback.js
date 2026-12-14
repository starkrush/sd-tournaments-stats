// Injected by check.py when sync/config.json has "feedback_url". No login: posts to the owner's Apps Script web app.
(function () {
  var URL_ = '__FEEDBACK_URL__', KEY = 'avalonFeedbackTimes';
  var b = document.createElement('button');
  b.type = 'button'; b.textContent = '✎ Feedback'; b.title = 'Suggest a change or report a problem';
  b.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:9999;padding:8px 14px;border-radius:999px;border:1px solid #c9ced8;background:#fff;' +
    'color:#111827;font:600 14px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.15);cursor:pointer';
  var dl = document.createElement('dialog');
  dl.style.cssText = 'max-width:440px;width:calc(100% - 32px);border:1px solid #c9ced8;border-radius:12px;padding:18px;font:14px system-ui,sans-serif;color:#111827';
  dl.innerHTML = '<form method="dialog" style="display:grid;gap:10px">' +
    '<strong style="font-size:16px">Feedback</strong>' +
    '<label>Type <select name="type" style="margin-left:6px;font:inherit"><option value="feature">Idea / feature</option><option value="bug">Something is wrong</option><option value="other">Other</option></select></label>' +
    '<textarea name="message" required minlength="3" maxlength="2000" rows="5" placeholder="What would you change or add?" style="font:inherit;padding:8px;border:1px solid #c9ced8;border-radius:8px;resize:vertical"></textarea>' +
    '<input name="name" maxlength="80" placeholder="Your name (optional)" style="font:inherit;padding:8px;border:1px solid #c9ced8;border-radius:8px">' +
    '<input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px">' +
    '<div class="fbmsg" style="min-height:1.2em;color:#4b5563"></div>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end"><button value="cancel" formnovalidate style="font:inherit;padding:7px 14px;border-radius:8px;border:1px solid #c9ced8;background:#fff;cursor:pointer">Close</button>' +
    '<button value="send" style="font:600 14px system-ui,sans-serif;padding:7px 14px;border-radius:8px;border:0;background:#111827;color:#fff;cursor:pointer">Send</button></div></form>';
  document.body.appendChild(b); document.body.appendChild(dl);
  var f = dl.querySelector('form'), msg = dl.querySelector('.fbmsg');
  b.onclick = function () { msg.textContent = ''; dl.showModal ? dl.showModal() : dl.setAttribute('open', ''); };
  f.addEventListener('submit', function (ev) {
    if (ev.submitter && ev.submitter.value === 'cancel') return;
    ev.preventDefault();
    var t = Date.now(), times = [];
    try { times = JSON.parse(localStorage.getItem(KEY) || '[]').filter(function (x) { return t - x < 600000; }); } catch (e) {}
    if (times.length >= 3) { msg.textContent = 'Thanks! You have sent a few already, please try again in a few minutes.'; return; }
    var body = JSON.stringify({ type: f.type.value, message: f.message.value.trim().slice(0, 2000), name: f.name.value.trim().slice(0, 80),
      website: f.website.value, page: location.pathname });
    msg.textContent = 'Sending…';
    fetch(URL_, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body })
      .then(function () {
        times.push(t); try { localStorage.setItem(KEY, JSON.stringify(times)); } catch (e) {}
        f.message.value = ''; msg.textContent = 'Thanks, your feedback was sent.';
        setTimeout(function () { dl.close && dl.close(); }, 1500);
      }, function () { msg.textContent = 'Could not send. Please check your connection and try again.'; });
  });
})();
