# EV Charger

A small installable web app (PWA) to log electric car charges: start/stop a charge,
or log one after the fact with start/end %, kWh, meter readings and odometer.
Tracks electric board meters (latest reading + price per kWh, used as defaults) and
shows a dashboard with cost, energy, consumption per 100 km, charging efficiency and more.

Live: https://ev-charger.wabmalia.eu/ (the old https://wabmalia.github.io/ev-charger/ redirects there)

## How data is stored

- Everything is saved on the device first (works offline).
- Optionally, sign in with Google and connect a **Google Sheet**. The app creates
  three tabs (`Vehicles`, `Meters`, `Charges`) and syncs both ways.
- Sharing: share the Google Sheet with someone (editor), then send them the
  "Copy invite link" URL from Setup. They sign in with their own Google account.
- Sync is per record, last edit wins, and new rows are appended, so two phones
  logging at the same time don't overwrite each other.
- You can read and fix data in the sheet directly. Rules: don't delete or rename
  the `id` column; to delete a charge set `deleted` to `TRUE` (or delete the row).
  Adding your own extra columns is fine, the app ignores them.

Apple sign-in isn't offered: storing data in iCloud from a web app needs a paid
Apple developer account (CloudKit). Google works on iPhone too.

## Google OAuth setup (one time, free)

1. https://console.cloud.google.com → create a project (e.g. "EV Charger").
2. **APIs & Services → Library** → enable **Google Sheets API** and **Google Drive API**.
3. **OAuth consent screen** (Google Auth Platform): External, app name "EV Charger",
   Data access: add the scopes `.../auth/drive.file` and `.../auth/spreadsheets`. Branding: home page, privacy and terms
   on `https://ev-charger.wabmalia.eu/` (`about.html`, `privacy.html`, `terms.html`), authorized
   domain `wabmalia.eu`. The domain is verified in Search Console as a Domain property (DNS TXT
   record in the Hetzner zone); a github.io address can't pass brand verification.
   Then **Audience → Publish app** (In production). The app is published and brand-verified.
4. **Credentials → Create credentials → OAuth client ID → Web application**:
   - Authorized JavaScript origins: `https://ev-charger.wabmalia.eu`, `http://localhost:5173`
   - Authorized redirect URIs: `https://ev-charger.wabmalia.eu/`, `http://localhost:5173/`
5. Put the client id in `.env` (`VITE_GOOGLE_CLIENT_ID=...`). It is public, so it is committed.
   It can also be overridden per device under Setup.

A Google session lasts about an hour. When the app opens
with an expired session it renews it silently (a quick redirect to Google with
`prompt=none` and back); if Google needs you to confirm, it shows "Sign in to sync"
instead. Everything keeps working offline in the meantime and syncs later.
No refresh tokens: a static site can't keep the client secret Google requires for
them.

Scopes:

- `drive.file` (non-sensitive): sheets the app created. Someone who only uses their own sheet
  never sees more than this. Settings lists the sheets the account created with the app (Drive
  API `files.list`, which with `drive.file` only returns those), so a new device reconnects in one tap.
- `email`: kept on the device as the login hint for silent sign-in.
- `spreadsheets` (sensitive, needs Google's scope verification): asked for only when joining a
  sheet someone else created, through an invite link, a pasted link or **Allow access**.
  `include_granted_scopes` keeps it in later sign-ins and silent renewals.

Sharing: **Invite someone** (Settings) shares or copies `https://ev-charger.wabmalia.eu/?sheet=<id>`.
The owner also shares the sheet itself with that person in Google (Editor). Opening the link
connects the app to the sheet and sign-in asks for `spreadsheets`. Settings also accepts a
pasted invite or Google Sheets link.

The Google Picker was used before (with `drive.file` only) but dropped: it's a docs.google.com
frame that needs third-party cookies, so Safari, Firefox, any browser on iOS and Chrome with
cookies blocked or several Google accounts answer it with "The API developer key is invalid".

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # merge, row parsing and metrics tests
npm run check    # typecheck
```

Stack: Preact + TypeScript + Vite, hand-written service worker (`public/sw.js`),
no backend. Pushing to `main` deploys to GitHub Pages.
