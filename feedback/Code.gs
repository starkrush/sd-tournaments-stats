// Feedback inbox for the Avalon odds page. Paste into Extensions > Apps Script of the feedback Google Sheet,
// then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). The page POSTs here.
var MAX_LEN = 2000;          // longest message kept
var MAX_PER_10_MIN = 40;     // overall cap, so a flood can't fill the sheet

function doPost(e) {
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.website) return out_('ok');                       // honeypot: bots fill the hidden field
    var msg = String(d.message || '').trim().slice(0, MAX_LEN);
    if (msg.length < 3) return out_('empty');
    var cache = CacheService.getScriptCache(), n = Number(cache.get('n') || 0);
    if (n >= MAX_PER_10_MIN) return out_('busy');
    cache.put('n', String(n + 1), 600);
    var type = ['bug', 'feature', 'other'].indexOf(d.type) >= 0 ? d.type : 'other';
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sh.getLastRow() === 0) sh.appendRow(['When (UTC)', 'Type', 'Message', 'Name', 'Page', 'Status']);
    var clean = function (s, n) { s = String(s || '').slice(0, n); return /^[=+\-@]/.test(s) ? "'" + s : s; }; // no formulas
    sh.appendRow([new Date(), type, clean(msg, MAX_LEN), clean(d.name, 80), clean(d.page, 200), 'new']);
    return out_('ok');
  } catch (err) {
    return out_('error');
  }
}
function doGet() { return out_('Feedback endpoint is running.'); }
function out_(s) { return ContentService.createTextOutput(JSON.stringify({ result: s })).setMimeType(ContentService.MimeType.JSON); }
