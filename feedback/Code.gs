// Feedback inbox for the Avalon odds page. Paste into a new Apps Script project (script.google.com, or the sheet's
// Extensions > Apps Script), then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
// The page POSTs here. Works bound to the sheet or standalone (then it opens the sheet by SHEET_ID).
var SHEET_ID = '1tvL6K2gHAV2sPjLKsXz2XnKVGa4i1YDZ2PKuz9h30e4'; // "Avalon odds page - feedback inbox"
var MAX_LEN = 2000;          // longest message kept
// Columns; new ones are only ever added on the right, so old rows keep lining up.
var HEADER = ['When', 'Type', 'Message', 'Name', 'Page', 'Status', 'Visitor id', 'Device', 'Language', 'Time zone',
  'Screen', 'Section', 'View', 'URL', 'Browser'];
var MAX_PER_10_MIN = 40;     // overall cap, so a flood can't fill the sheet
// Blocking: put a Visitor id (column G of the inbox) in column A of the "Blocked" tab. That visitor's sends are
// not saved to the inbox and their page shows what looks like an ordinary connection error. Their attempts go to
// the hidden "Blocked log" tab (unhide it to read). The id lives in the visitor's browser, so clearing site data,
// a private window or another browser/device gets a new id: this stops casual repeat senders, not a determined one.
var BLOCKED = 'Blocked', BLOCKED_LOG = 'Blocked log', MAX_BLOCKED_LOG_PER_10_MIN = 20;

function doPost(e) {
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.website) return out_('ok');                       // honeypot: bots fill the hidden field
    var msg = String(d.message || '').trim().slice(0, MAX_LEN);
    if (msg.length < 3) return out_('empty');
    var cache = CacheService.getScriptCache();
    var ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SHEET_ID);
    var clean = function (s, n) { s = String(s || '').slice(0, n); return /^[=+\-@]/.test(s) ? "'" + s : s; }; // no formulas
    var vid = String(d.visitor || '').trim().slice(0, 40);
    if (vid && isBlocked_(ss, vid)) {
      // Not saved to the inbox. Logged (capped) to the hidden tab; the page renders 'unavailable' as a connection error.
      var b = Number(cache.get('b') || 0);
      if (b < MAX_BLOCKED_LOG_PER_10_MIN) {
        cache.put('b', String(b + 1), 600);
        tab_(ss, BLOCKED_LOG, ['When', 'Visitor id', 'Message', 'Page'], true)
          .appendRow([new Date(), clean(vid, 40), clean(msg, MAX_LEN), clean(d.page, 200)]);
      }
      return out_('unavailable');
    }
    var n = Number(cache.get('n') || 0);
    if (n >= MAX_PER_10_MIN) return out_('busy');
    cache.put('n', String(n + 1), 600);
    var type = ['bug', 'feature', 'other'].indexOf(d.type) >= 0 ? d.type : '';
    var sh = ss.getSheets()[0];
    if (sh.getLastRow() === 0 || sh.getRange(1, 7).getValue() !== HEADER[6]) sh.getRange(1, 1, 1, HEADER.length).setValues([HEADER]);
    sh.appendRow([new Date(), type, clean(msg, MAX_LEN), clean(d.name, 80), clean(d.page, 200), 'new',
      clean(d.visitor, 40), clean(d.device, 20), clean(d.lang, 40), clean(d.tz, 60), clean(d.screen, 60),
      clean(d.section, 120), clean(d.view, 300), clean(d.url, 500), clean(d.ua, 400)]);
    return out_('ok');
  } catch (err) {
    return out_('error');
  }
}
// The tab named `name`, made (at the end, so the inbox stays first) with a header row if it is missing.
function tab_(ss, name, header, hidden) {
  var t = ss.getSheetByName(name);
  if (!t) {
    t = ss.insertSheet(name, ss.getSheets().length);
    t.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    t.setFrozenRows(1);
    if (hidden) t.hideSheet();
  }
  return t;
}
// True if `vid` is in column A of the Blocked tab (case and spaces ignored). Creates the tab on first use.
function isBlocked_(ss, vid) {
  var t = tab_(ss, BLOCKED, ['Visitor id', 'Note'], false), last = t.getLastRow();
  if (last < 2) return false;
  var ids = t.getRange(2, 1, last - 1, 1).getValues(), want = vid.toLowerCase();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]).trim().toLowerCase() === want) return true;
  return false;
}
// Optional: run once from the editor (pick "setup" in the function menu, then Run) to make both tabs right away.
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SHEET_ID);
  tab_(ss, BLOCKED, ['Visitor id', 'Note'], false);
  tab_(ss, BLOCKED_LOG, ['When', 'Visitor id', 'Message', 'Page'], true);
}
function doGet() { return out_('Feedback endpoint is running.'); }
function out_(s) { return ContentService.createTextOutput(JSON.stringify({ result: s })).setMimeType(ContentService.MimeType.JSON); }
