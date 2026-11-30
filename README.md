# CashTrack

A small personal expense tracker: categories, months, allowance, graphs, and an Excel export.
Works offline (installable web app) and syncs through Supabase.

No data is stored in this repository. Everything lives behind a login, protected by row-level security.

- `index.html`, `styles.css`, `app.js` – screens
- `store.js` – on-device storage (offline first)
- `sync.js` – login + sync with Supabase
- `xlsx.js` – builds the .xlsx file in the browser
- `sw.js` – offline cache
- `config.js` – Supabase URL + publishable key (public by design)
