# pokedex.world

Pokémon GO collection tracker with accounts, cloud-synced progress, live chat, public profiles, trading, and moderation (Supabase).

## Features

- **Tracker:** National / Shiny / Lucky / XXL / XXS / Dynamax / Gigantamax / Mega / Shadow / Purified / 100% / Costume / Forms / Backgrounds. Progress syncs per account (login required when Supabase is configured). Local-only guest mode is used only if Supabase is not set up.
- **Trainers & profiles** (`/u/name`): bio, avatar/banner links, team, friend code, custom URL, 5 colour themes, badges, follow / followers, profile views, privacy toggles, "Following" feed, trainer search.
- **Trading** (`/trading`, `/matches`, `/list-generator`): public For Trade / Looking For lists, match finder (two-way matches first), friend-code copy, list generator with PNG download.
- **Community** (`/community`, `/events`, `/suggestions`): leaderboard (all time / month / 90 days), events with calendar (.ics) export, suggestions board with voting.
- **Chat:** live global chat, report messages, click names to open profiles.
- **Moderation** (`/admin`, mods + admins): reports, ban appeals, ban/unban (24 h / 7 d / 30 d / permanent), mod log, stats. Admins also: roles, badges, announcements, events.
- **PWA:** installable, offline shell, sprite cache.

## Files

| File | Purpose |
|---|---|
| `index.html`, `app.js` | Page + tracker, accounts, sync, chat |
| `social.js`, `trading.js`, `admin.js` | Router + profiles/community, trading, moderation |
| `config.js` | **Your Supabase URL + publishable key** |
| `supabase.sql` | Step 1: progress + chat tables, permissions |
| `social.sql` | Step 2: profiles, follows, trading, moderation, events… |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | PWA |
| `vercel.json`, `_redirects`, `serve.py` | Clean-URL support (hosting + local) |

## Setup

1. Create a Supabase project. **SQL Editor:** run `supabase.sql`, then `social.sql` (both safe to re-run).
2. **Authentication → Providers → Email:** turn **OFF "Confirm email"**.
3. **Project Settings → API Keys:** put the Project URL and the **Publishable** key in `config.js`. Never use the secret key.
4. Sign up on the site, then make yourself admin (SQL Editor, once):
   ```sql
   update public.profiles set is_admin = true where lower(username) = lower('YOUR_USERNAME');
   ```
   Reload the site; an **Admin** tab appears. Promote moderators from Admin → Users.
5. Host the folder at the **root of a domain** (Netlify, Vercel, Cloudflare Pages). `vercel.json` / `_redirects` make `/dex`, `/u/name` etc. work. On other hosts add a rewrite of every path without a file extension to `/index.html`.

Local testing (needs the SPA fallback, so don't use `python -m http.server`):

```bash
python serve.py 8080
```

## Notes

- No password recovery (accounts have no real email). Reset a user manually in Authentication → Users.
- Avatars/banners are image links (https), not uploads.
- Roles, bans, ban reasons, rate-limits and chat deletes are enforced in the database, not the browser.
- Deploying an update? Bump `VERSION` in `sw.js` so installed copies refresh.
