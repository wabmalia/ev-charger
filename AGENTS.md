# EV Charger

PWA for logging EV charges, deployed to GitHub Pages from `main` via `.github/workflows/deploy.yml`.
Live at https://ev-charger.wabmalia.eu (custom domain set in the repo Pages settings; DNS is a CNAME in the Hetzner zone `wabmalia.eu`).

- `src/types.ts` – records + `SCHEMA` (column names of the Google Sheet tabs). Adding a field: add it to
  the interface and `SCHEMA`; sync appends missing columns to existing sheets automatically.
- `src/store.ts` – localStorage state, `save()` marks records dirty and schedules a sync.
- `src/google.ts` – OAuth implicit flow via redirect (popups break in installed PWAs) + Sheets sync.
  Scopes: `drive.file` for sheets the app created; `spreadsheets` (sensitive) only when joining a shared
  sheet via an invite link (`?sheet=<id>`), a pasted link or "Allow access". No Google Picker (blocked by
  third-party cookie rules in many browsers).
- `src/merge.ts` – pure merge plan (tested). `src/metrics.ts` – dashboard numbers (tested).
- Never hard-delete records; set `deleted: true` so the deletion syncs.
- Run `npm run check && npm test && npm run build` before pushing.
- Bump `CACHE` in `public/sw.js` when unhashed files change (icons, manifest) or the caching strategy changes; hashed JS/CSS refresh on their own.
- Icons: `branding/logo.svg` (full square) is the source; PNGs in `public/` and `branding/` are rendered from it.
