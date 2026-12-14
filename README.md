# Avalon tournament odds page

The public page is served by GitHub Pages from this repo. A GitHub Action (`.github/workflows/sync.yml`)
downloads the scoreboard sheet (it is "anyone with the link can view", so no login is needed),
and when a new game is finished it reruns the odds simulation, commits the rebaked page and redeploys.
When nothing is new, it commits and deploys nothing. Everything here runs on GitHub's free tier for public repos.

## Layout
- `sync/config.json`: `active` and `sheet_id` for the current tournament.
- `sync/check.py`: one check (reads the sheet, runs `sim.js`, rebakes `page/index.html`, builds `site/`).
- `sync/last.json`: last game synced. `page/index.html` + `page/tabs.js`: the live page with its data baked in.
- `archive/`: the past-tournaments add-on, wrapped around the page by `assemble.py`.
- `site/` (not committed): what Pages serves. It includes `ver.json`; an open page polls it and reloads itself when it changes.

## How the sync runs
An hourly run (GitHub's schedule, free on public repos) stays up for about 55 minutes and checks the sheet every minute.
When a new game is in, it rebuilds, commits and deploys, then starts a fresh run to keep watching. It stops early when
no game is due and the next one is over an hour away, or when every game is done. The page has a "Refresh now" button.

## New tournament
1. Edit `sync/config.json`: `"active": true`, new `sheet_id`. Reset `sync/last.json` to `{"g": 0, "pts": null}`.
2. Check `sync/read_sheet.py` and `sync/sim.js` (game list `AV`) still match the new sheet.

## End of a tournament
Set `"active": false` in `sync/config.json`. Paused runs exit in seconds.

## Rebuild by hand
Actions > sync > Run workflow, tick "force".

## Feedback
The page's "Feedback" button (shown once `feedback_url` is set in `sync/config.json`) posts to a Google Apps Script
web app (`feedback/Code.gs`) owned by the site owner, which appends rows to the "Avalon odds page - feedback inbox"
Google Sheet (id `1tvL6K2gHAV2sPjLKsXz2XnKVGa4i1YDZ2PKuz9h30e4`). No login for viewers. Honeypot field, 2000-character cap,
3 sends per 10 minutes per browser, 40 per 10 minutes overall. One-time setup: `feedback/DEPLOY.md`.

Reading the feedback (for a future Claude thread): open the sheet with the Google Drive connector
(`read_file_content` on the id above); do not make it public. Columns: When, Type (blank now), Message,
Name (blank now), Page, Status, then anonymous context: Visitor id (random, kept in the viewer's browser), Device,
Language, Time zone, Screen, Section in view, View settings, URL, Browser. No IP addresses. Summarise rows with Status `new`, grouped by type, merging duplicates, and propose which to build.
The owner marks rows `done` or `skip` in the Status column; only the owner edits the sheet.
