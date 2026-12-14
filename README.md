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

## New tournament
1. Edit `sync/config.json`: `"active": true`, new `sheet_id`. Reset `sync/last.json` to `{"g": 0, "pts": null}`.
2. Check `sync/read_sheet.py` and `sync/sim.js` (game list `AV`) still match the new sheet.
3. Turn the cron-job.org job on for game days.

## End of a tournament
Set `"active": false` in `sync/config.json` and turn the cron-job.org job off.

## Faster updates with cron-job.org (free)
GitHub's own schedule (every 10 minutes here) often runs late, so an outside timer triggers the workflow instead.
1. GitHub: Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token.
   Repository access: Only select repositories > this repo. Permissions: Repository > Actions: Read and write. Nothing else.
2. cron-job.org (free account): Create cronjob.
   - URL: `https://api.github.com/repos/starkrush/sd-tournaments-stats/actions/workflows/sync.yml/dispatches`
   - Schedule: every 2 minutes (limit it to game days/hours if you like).
   - Advanced: request method POST; headers `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`,
     `X-GitHub-Api-Version: 2022-11-28`; request body `{"ref":"main"}`.
   - A successful trigger returns HTTP 204.
