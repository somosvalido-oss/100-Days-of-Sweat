# CLAUDE.md — 100 Days of Sweat tracker

Context for Claude Code sessions on this project.

## What this is
Alessandro's tracker for the Yes Theory "100 Days of Sweat" challenge: one workout + one Reel every day, 17 Oct 2026 → 24 Jan 2027 (day 1 = 2026-10-17, Madrid time). Goals: build an activity habit for mental health, document progress, share it publicly.

## Stack
- Cloudflare Worker (`src/index.js`) serving static assets from `public/` + JSON API
- D1 database `sweat100` — id `f171b6a7-1f21-4991-aa40-55316404b78c` (tables already created in production from `schema.sql`; Day 1 seeded)
- R2 bucket `sweat100-photos` for photo uploads
- Cron every 3 h → `syncAll()` in `src/sync.js` (Google Health API v4 only)
- Apple Health arrives via an iOS Shortcut POSTing to `/api/ingest/health`
- iPhone widget: `widget/sweat100-widget.js` (Scriptable)
- No build step, no framework. Chart.js is vendored at `public/vendor/chart.umd.min.js`.

## Decisions already made
- Public dashboard, private editing. Single admin password = secret `ADMIN_TOKEN` (Bearer header or HttpOnly cookie `s100`). The cookie holds an HMAC derived from the password, never the password itself; changing `ADMIN_TOKEN` logs out all devices.
- Login lockout: 10 wrong passwords (login form or Bearer) per IP in 15 min → 429 for that IP (`auth_failures` table, `src/util.js`). Wrong cookies aren't counted (an HMAC can't be guessed), so a stale cookie never locks the owner out.
- Schema changes go in `migrations/NNNN_*.sql` (applied with `npm run db:migrate`) AND in `schema.sql`, using `IF NOT EXISTS` so both paths stay idempotent. The live database predates migrations; 0001 is the first one applied there.
- "Full day" = workout done AND Reel posted (`full` in `/api/days`, `full_days` in summary): orange square with a green corner on the sheet and the widget.
- Benchmarks are public. Tests are defined in `BENCHMARKS` in `src/index.js`; times stored in seconds.
- Link previews: `public/og.png` (static, 1200×630); the Worker runs first for `/` (`run_worker_first`) to write absolute `og:image`/`og:url` URLs.
- Mood, energy, weight, resting HR, notes and private photos are hidden from the public API (`PUBLIC_DAY_FIELDS` in `src/index.js`).
- A day counts as done if it has an activity, minutes > 0, or Apple Health workout minutes > 0. Manual entries win over Health data; Health only fills empty fields.
- Fitbit: legacy Fitbit Web API shuts down 30 Oct 2026 — don't build on it. Google Health API (`https://health.googleapis.com/v4`) is built (`syncGoogleHealth` in `src/sync.js`, platform `google_health`): unverified OAuth client (cap 100 users), consent screen must be In production (Testing expires refresh tokens after 7 days), account linked in the Google Health mobile app. Read-only scopes `googlehealth.activity_and_fitness.readonly` + `googlehealth.health_metrics_and_measurements.readonly`. Each run re-reads the last 7 days (dailyRollUp for steps / active-energy-burned, list for daily-resting-heart-rate and exercise) and writes through `applyHealth()` in `src/health.js`, shared with the Apple Health ingest. Auto-detected exercises (recordingMethod PASSIVELY_MEASURED / DERIVED, e.g. SmartTrack walks) don't count. API reference: discovery doc at `https://health.googleapis.com/$discovery/rest?version=v4`.
- Privacy policy at `/privacy` (`public/privacy.html`) includes the Google API Limited Use statement; keep it in sync with the scopes and what's public.
- Photos resized client-side to 2048 px JPEG before upload (also converts HEIC).
- Instagram/TikTok integrations were removed (6 Dec 2026, accounts can't be linked): no sync, no Content section, no views/followers. The `posts` / `follower_snapshots` / `oauth_tokens` tables are left in place (data kept, unused). Reels are tracked by hand via `reel_done`.
- "Train with me": public form on the dashboard → `suggestions` table (migration 0002). Public POST is rate limited (5 per IP per hour, 200 pending max, honeypot field `website`); the public GET returns only `accepted` rows without contact/IP; the owner accepts/declines/deletes on `/log.html`. Each new suggestion is also emailed to somos.valido@gmail.com via the `send_email` binding `EMAIL` (`src/mail.js`; sender `MAIL_FROM`, default suggestions@100daysofsweat.com; needs Email Routing on that domain with the destination verified). Mail failures are logged, never block the suggestion.

## Status (18 Oct 2026)
- Built and tested locally with `wrangler dev` (login, day upsert, health ingest, photo upload/serve, streak, summary, sync error handling).
- NOT yet deployed: user needs `npx wrangler login`, `npx wrangler secret put ADMIN_TOKEN`, `npm run db:migrate`, `npm run deploy`.
- Google Health (Fitbit) sync built (19 Oct 2026); needs `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` secrets and a deploy, then Connect on `/log.html`. Untested against a real account yet.
- Benchmarks built (table, API, log form, dashboard tiles + chart).
- Ideas not built yet: evening reminder, daily share card for Stories, end-of-challenge recap page.

## Commands
- `npm run dev` — local server on :8787 (needs `.dev.vars` with `ADMIN_TOKEN=...` and `npm run db:local` once)
- `npm run db:migrate` — apply `migrations/` to production D1 (run before deploying a schema change)
- `npm run deploy` — deploy to Cloudflare
- `npx wrangler d1 execute sweat100 --remote --command "SELECT * FROM days"` — query production
- `npx wrangler tail` — live logs

## UI notes
- Visitors only (not when logged in as the owner): the invitation card, the sticker row, the falling stickers and the Train-with-me form. The owner sees the plain dashboard; suggestions are managed on `/log.html`.
- On load the dashboard shows an invitation card ("Want to work out together?"): "Yes" scrolls to the Train-with-me form, "Maybe later" dismisses. Clicking a day that had an action (workout, Reel or photos) opens the same card style with all its details. Missed/empty/future days are not clickable. The Minutes-per-day chart was removed.
- Stickers: square face crops in `public/stickers/`, listed in `public/stickers/index.json` (add a file + a manifest entry, deploy). Shown as a tilted row under the hero and one random one on the invitation card. Styling is CSS only (white border, tilt, tap to wiggle), no background removal.
- Falling stickers (`startRain()` in `public/index.html`, `.rain`/`.fall` in `app.css`): a fixed, tap-through layer; one sticker spawns every ~2 s on alternating left/right edges (max 9 on screen), removed on animationend, off for `prefers-reduced-motion`.
