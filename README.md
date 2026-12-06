# Run Log

A personal half-marathon training log for iPhone. Plain HTML/CSS/JS, no build step,
no backend. Data lives only in the phone's IndexedDB. Works offline once installed.

Screens: **Today** · **Log** · **Plan** · **Stats** · **Rules** (rules, zones, goals,
strength routines and backup/import).

> `training-data.json` is personal health data. It is in `.gitignore` and must never
> be committed or uploaded. The app loads it on the phone with **Load my data**.

## Files

```
index.html              app shell (iOS meta tags, safe areas)
manifest.webmanifest    web app manifest
sw.js                   service worker: precaches everything for offline use
css/app.css             styles (dark only)
js/main.js              boot, router, tab bar, update prompt
js/db.js · js/store.js  IndexedDB + in-memory state
js/ui.js                DOM helpers, sheets, share/download
js/lib/time.js          Manila dates, duration parsing, pace       (tested)
js/lib/plan.js          statuses, week summaries, nudges           (tested)
js/lib/io.js            import merge, JSON/CSV export              (tested)
js/screens/*.js         setup, today, log, plan, stats, rules
icons/                  app icons
tests/                  tests with synthetic data
```

## Tests

- In a browser: serve the folder and open `/tests/`.
- With Node 18+: `npm test`.

## Deploy to GitHub Pages

GitHub Pages is free for **public** repositories. The repo contains only app code,
never your data.

### Option A: Git + GitHub CLI (recommended)

Use **PowerShell**, not Command Prompt (Start menu → type *PowerShell*):

```powershell
winget install --id Git.Git -e
winget install --id GitHub.cli -e
```

Close that window and open a **new PowerShell window** so it picks up the newly
installed `git` and `gh`. Then:

```powershell
gh auth login
cd $HOME\Downloads\training
git init -b main
git add .
git status        # training-data.json and claude-code-prompt.md must NOT be listed
git commit -m "Run Log"
gh repo create runlog --public --source . --push
gh api -X POST "repos/{owner}/runlog/pages" -f "source[branch]=main" -f "source[path]=/"
```

After a minute or two the app is live at `https://<your-github-username>.github.io/runlog/`.

### Option B: upload in the browser

1. Go to <https://github.com/new>, name it `runlog`, choose **Public**, then **Create repository**.
2. Click **uploading an existing file** and drag in these items only:
   `index.html`, `manifest.webmanifest`, `sw.js`, `.nojekyll`, `README.md`, `.gitignore`,
   `package.json`, and the folders `css`, `js`, `icons`, `tests`.
   **Do not** drag `training-data.json` or `claude-code-prompt.md`.
3. Click **Commit changes**.
4. Go to **Settings → Pages**. Under *Build and deployment* choose **Deploy from a branch**,
   branch **main**, folder **/ (root)**, then **Save**.

### Shipping an update later

Change the code, bump `VERSION` in `sw.js` (`v1` → `v2`), then push or upload again.
The next time you open the app on the phone it shows **A new version is ready → Reload**.

## Install on iPhone (iOS 18, Safari)

1. **Put the data file in Files.** From email: tap the attachment, then Share →
   **Save to Files**. From Google Drive: ⋯ → **Send a copy** → **Save to Files**.
2. Open **Safari** (it must be Safari) and go to `https://<your-github-username>.github.io/runlog/`.
3. Tap the **Share** button, scroll down, tap **Add to Home Screen**, then **Add**.
4. Open **Run Log from the new Home Screen icon**. Don't use the Safari tab: Home Screen
   apps keep their own storage, separate from Safari.
5. Tap **Load my data**, then **Choose File** → Browse → `training-data.json`.
6. Done. To check offline mode, turn on Airplane Mode and open the app.

## Backups and Claude

- **Rules → Backup**: *Export JSON* (full backup, re-importable) or *Export CSV*
  (one row per log plus every unlogged session, for spreadsheets or Claude). Both
  open the iOS share sheet.
- A small banner on **Sundays** reminds you to export if you haven't that week.
- **Import JSON** restores a backup or loads an updated plan from Claude. Weeks in the
  file replace those weeks of the plan. Logs are never deleted, and a log already on
  the phone keeps its phone version.
- Deleting the Home Screen icon deletes the app's data. Export first.
