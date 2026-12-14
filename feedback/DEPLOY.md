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

If you later change `Code.gs`: Deploy > Manage deployments > edit (pencil) > Version: New version > Deploy.
The URL stays the same.

To turn the button off, remove `feedback_url` from `sync/config.json` and rebuild.
