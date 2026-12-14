# Turning on the Feedback button (one time, about 3 minutes)

Viewers never log in: the page posts to a small Google Apps Script web app that runs under your Google account
and appends a row to your sheet "Avalon odds page - feedback inbox". Free; nothing secret goes in the page.

Use the Google account that owns the sheet. If several Google accounts are signed in to your browser, do this in a
private/incognito window signed in to only that account: otherwise "Extensions > Apps Script" can fail with
"Sorry, unable to open the file at present".

1. Go to https://script.google.com/home/projects/create (check the avatar top right is the sheet's owner account).
   Rename the project "Avalon feedback" (click "Untitled project").
2. Delete what is in `Code.gs` and paste the whole of [`feedback/Code.gs`](Code.gs) from this repo. Click the save icon.
   (It opens the sheet by its id, so it does not need to be created from inside the sheet.)
3. **Deploy > New deployment**. Click the gear next to "Select type" and pick **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy**, then **Authorize access**, pick your account. Google shows "Google hasn't verified this app":
     click **Advanced > Go to (project name) (unsafe)** > **Allow**. (It is your own script; it only touches this sheet.)
4. Copy the **Web app URL** (ends in `/exec`). Opening it in a browser should say "Feedback endpoint is running."
5. Paste that URL to Claude in the project, or add it yourself to `sync/config.json`:
   `"feedback_url": "https://script.google.com/macros/s/.../exec"`. The button appears on the next rebuild
   (Actions > sync > Run workflow, tick "force").

If you later change `Code.gs`: open the "Avalon feedback" project at https://script.google.com/home, select all of
`Code.gs`, paste the new [`feedback/Code.gs`](Code.gs), click save, then **Deploy > Manage deployments** > pencil
(edit) > Version: **New version** > **Deploy**. The URL stays the same. (If Google asks to authorize again, allow it.)

## Blocking a visitor
Each inbox row has a **Visitor id** (column G, like `v-k3j9x2ab1f0q`).
1. Open the feedback sheet. A **Blocked** tab is created automatically the first time anyone sends feedback after
   the redeploy. To make it right away instead: in the Apps Script editor pick **setup** in the function menu at the
   top (next to "Debug") and click **Run**. Or add a tab yourself named exactly `Blocked`.
2. In the Blocked tab, put the Visitor id in column A (header row: `Visitor id`, `Note`), anything you like in column B.
   Case and stray spaces don't matter. Delete the row to unblock. It takes effect on their next send; no redeploy.

What the blocked visitor sees: the same "Connection error" box the page shows when the network really fails, with
"Please let Starkrush know if this page appears." and a small code that ends in their Visitor id, so if someone
mentions it you can look the id up. Their message is **not** saved to the inbox; it goes to a hidden tab
**Blocked log** (When, Visitor id, Message, Page), at most 20 entries per 10 minutes. To read it: the sheet's
menu at the bottom-left (☰ All sheets) or View > Hidden sheets > Blocked log. Blocked sends don't count toward the
40-per-10-minutes cap, so a blocked flood can't lock out everyone else.

Limitation: the Visitor id is a random value kept in the visitor's browser (no IP). Clearing site data, a private
window, or another browser or device gives a new id, so this stops casual repeat senders, not a determined one.

To turn the button off, remove `feedback_url` from `sync/config.json` and rebuild.
