# Avalon tournament odds page

The public page is served by GitHub Pages from this repo. A GitHub Action (`.github/workflows/sync.yml`)
downloads the scoreboard sheet (it is "anyone with the link can view", so no login is needed),
and when a new game is finished it reruns the odds simulation, commits the rebaked page and redeploys.
When nothing is new, it commits and deploys nothing. Everything here runs on GitHub's free tier for public repos.

## Layout
- `sync/config.json`: `active`, `tournament` (its number) and `sheet_id` for the current tournament; `global_sheet_id` is the organisers' ProAvalon Tourney Global Sheet.
- `sync/check.py`: one check (reads the sheet, runs `sim.js`, rebakes `page/index.html`, builds `site/`).
- `sync/last.json`: last game synced. `page/index.html` + `page/tabs.js`: the live page with its data baked in.
- `archive/`: the past-tournaments add-on (`addon.html`), wrapped around the page by `assemble.py` with its data `archive.json`.
  - `archive/build/`: the pipeline that makes `archive.json` from `archive/data/` (parsed sheets `out/`, `out8/`, odds histories `hist/`, `hist8/`,
    names, and the per-player/cross-tournament numbers `stats*.json`, `cross*.json`, `verify*.json`). `update.py` runs it for one tournament.
- `site/` (not committed): what Pages serves (plus `files.json`, and `/dev/`, see Dev preview). It includes `ver.json`; an open page polls it and reloads itself when it changes.

## How the sync runs
An hourly run (GitHub's schedule, free on public repos) stays up for about 55 minutes and checks the sheet every minute.
When a new game is in, it rebuilds, commits and deploys, then starts a fresh run to keep watching. It stops early when
no game is due and the next one is over an hour away, or when every game is done. The page has a "Refresh now" button.

## Archive and all-time stats
After each synced game (and on a forced rebuild) `check.py` runs `archive/build/update.py` for the config's `tournament`:
`norm.py` reads its sheet into `archive/data/out/tN.json`; the global sheet is downloaded and `gsheet.py`, `cross.py` and
`build_data.py` rebuild the numbers and `archive/archive.json`, which the watcher commits with the page.
- While the tournament is being played (`active` and games still to play) it is "live": the add-on takes its numbers from the
  page's own live data and flags them "so far"/"in progress"; the archive lists it but leaves it out of champions, near misses,
  calibration, fantasy and draft until it ends.
- Once every game on the sheet is played, `hist.js` rebuilds its odds after every game (1M runs, about a minute) and it joins
  every all-time view like the past tournaments. The page's tournament picker lists the config's tournament first (its own
  live views) and every archived one under it.
- If the archive step fails (say a new sheet layout `norm.py` can't read), the sync still publishes the page with the last archive.

## Secret Hitler archive (sh-dev)
Past SH tournaments (#1 to #16) are built by hand, since they no longer change: `python3 -I archive/build/sh_norm.py`
(reads the SH global sheet and each tournament's sheet through their htmlview pages on docs.google.com into
`archive/data/sh/games.json` and `sheet.json`; `--cache DIR` reuses downloads), then `python3 -I archive/build/sh_build.py`
(writes `archive/sh.json` for the page, and `archive/data/sh/verify.json`, every difference from the sheet's Personal Stats).
- Games, players, roles, modes and team wins come from the global "Game Results & Roles" tab (788 games, split parts
  weighted 1/3 or 1/4). Bonus games (mode BD, #10) are kept but left out of every count, as the sheet does.
- Players are the sheet's current names (old names mapped); teams and rosters from Personal Stats and the Teams tab.
- Points: official team totals (Teams tab) and personal scores (Personal Stats) are used as they are. Per-game points
  are read where a tournament sheet has a Points column (#6, #8, #11, #12, #14, #15, #16); otherwise null.
- `archive/data/sh/names_cross.csv` is the owner's SH -> Avalon name list; "yes" rows become `cross` in sh.json.
- `python3 -I archive/build/sh_extra.py` reads MVP, Dark Horse and organisers (global sheet, Global tab) and every tournament's
  Fantasy League tab (SH #6 on) into `archive/data/sh/extra.json`; sh_build.py adds them (names mapped to current names).
- `python3 -I archive/build/sh_tabs.py [--cache DIR]` reads each tournament sheet's own tabs into `archive/data/sh/tabs.json`:
  every team tab's points per player per game (summed per team: the team's points per game, deductions included; #16 from
  its Schedule + Games tab), draft rounds (#10 to #13; pick = snake draft in team-tab order) or picks (#14, #15), team colours
  (Leaderboard name cells) and dates where a sheet gives them (#5, #6, #11 to #13; year from the weekday). sh_build.py turns
  them into `tp` (team points per game), `gs` (scoring per game: a win's points, or for a split game the points for winning
  c parts, the sheets' 1/2/4 then 1/3/5 rule), filled game points, deductions (negative differences; games where the
  team tabs and the global game rows disagree both ways are left out) and `draft`.
- Odds after every game: `node archive/build/sh_hist.js archive/sh.json archive/data/sh/hist.json 200000` (about 6 minutes),
  then sh_build.py again to merge it. Model: each game 3 random teams are the Fascist side, which wins at the all-SH rate;
  winners score by `gs`; actual points from `tp`; ties on wins; any gap to the sheet's totals comes off after the last game.
- Order: sh_norm.py, sh_extra.py, sh_tabs.py, sh_build.py, sh_hist.js, sh_build.py.

## New tournament
1. Edit `sync/config.json`: `"active": true`, new `tournament` number and `sheet_id`. Reset `sync/last.json` to `{"g": 0, "pts": null}`.
2. Check `sync/read_sheet.py` and `sync/sim.js` (game list `AV`) still match the new sheet.
3. Add the new tournament's raw name -> global name map as `T<n>_name` in `archive/data/names.json` (from the global sheet's
   Names Correspondance tab) so its players join up with their past records; until then names are kept as written.
4. Add its captains to `DFCAP` in `archive/addon.html` once it ends (the add-on falls back to the drafter sheet's round 0 meanwhile).

## End of a tournament
Set `"active": false` in `sync/config.json`. Paused runs exit in seconds. The last synced game already rebuilt the archive
with the tournament as finished; "Run workflow" with "force" redoes it (for example after the global sheet catches up).

## Dev preview (/dev/)
The Secret Hitler work is built on the `sh-dev` branch and served at https://starkrush.github.io/sd-tournaments-stats/dev/
(the live Avalon page at the root is untouched). Pages serves one site and only main may deploy it, so:
- every push to `sh-dev` runs `.github/workflows/dev.yml` (on that branch), which starts `pages.yml` on main;
- `pages.yml` checks out `sh-dev`, runs that branch's `sync/build_dev.py site/dev` (offline: assembles its page and archive,
  adds a "DEV PREVIEW" banner and noindex, keeps its saved settings apart from the live page's), then
  `sync/pages_merge.py --own dev` copies the live root files (listed in the live `files.json`) into the upload unchanged;
- `sync.yml` runs `sync/pages_merge.py --own root` before it uploads, which copies the live `/dev/` files into the upload.
So neither deploy wipes the other. If the live Avalon page can't be fetched, `pages.yml` stops without deploying.
Rebuild /dev/ by hand: Actions > dev preview > Run workflow. To drop the preview later, stop deploying it and remove the
`--own root` step from sync.yml (or delete live `dev/files.json`); the next main deploy then leaves /dev/ out.

## Rebuild by hand
Actions > sync > Run workflow, tick "force".

## Feedback
The page's "Feedback" button (shown once `feedback_url` is set in `sync/config.json`) posts to a Google Apps Script
web app (`feedback/Code.gs`) owned by the site owner, which appends rows to the "Avalon odds page - feedback inbox"
Google Sheet (id `1tvL6K2gHAV2sPjLKsXz2XnKVGa4i1YDZ2PKuz9h30e4`). No login for viewers. Honeypot field, 2000-character cap,
3 sends per 10 minutes per browser, 40 per 10 minutes overall. One-time setup: `feedback/DEPLOY.md`.
Blocking: Visitor ids listed in the sheet's "Blocked" tab (column A) are not saved; the script returns
`unavailable`, which the page shows as a generic "Connection error" (same as a real network failure) asking them
to tell Starkrush. Their attempts go to the hidden "Blocked log" tab. Ids are client-side, so easily reset.
Steps: `feedback/DEPLOY.md` > Blocking a visitor.

Reading the feedback (for a future Claude thread): open the sheet with the Google Drive connector
(`read_file_content` on the id above); do not make it public. Columns: When, Type (blank now), Message,
Name (blank now), Page, Status, then anonymous context: Visitor id (random, kept in the viewer's browser), Device,
Language, Time zone, Screen, Section in view, View settings, URL, Browser. No IP addresses. Summarise rows with Status `new`, grouped by type, merging duplicates, and propose which to build.
The owner marks rows `done` or `skip` in the Status column; only the owner edits the sheet.
