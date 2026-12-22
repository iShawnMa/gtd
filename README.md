<img src="public/logo.svg" width="88" height="88" alt="Time Ledger logo" />

# Time Ledger · GTD with a 24-hour timeline

**English** · [简体中文](README.zh-CN.md)

A GTD tool whose main view is a **24-hour horizontal axis**. A task is not just a status — it occupies a slot in time. Put the two together and your to-do list becomes a readable ledger of how a day actually gets spent, with a pomodoro timer to keep attention inside the slot you planned.

- Frontend: Next.js 16 (App Router) + React 19 + Tailwind CSS 4
- Backend: a single set of Route Handlers, state stored in SQLite via `node:sqlite` — no external services
- Deploy: self-hosted (nginx + pm2 + standalone) or Vercel — see the trade-off notes below
- UI language: **Chinese / English**, switchable at runtime from the top bar (no reload needed)

## Features

- **Tasks**: quick capture (Enter sends to Inbox), unscheduled/done groups, lists and priority, status flow, delete.
- **Owners**: every task can belong to a person; the toolbar switches between one person and "everyone", and timeline, sidebar and metrics all follow.
- **Two sets of times**: planned start/end plus actual start/end, edited with a date-time picker and saved on change.
- **Timeline**: interval tasks are drawn as bars (width = duration); tasks with only a start time get a vertical tick plus a capsule label; overlaps are packed into swimlanes with hatching; a red "now" line refreshes every 30s; drag-select an interval to zoom in (snaps to 15 minutes).
- **Color semantics**: completed tasks are filled with bamboo green `#B9DEC9`; today's unfinished tasks whose start time has passed are filled with peach `#F0ADA0` (debt warning); not-yet-due tasks keep their list color.
- **Metrics**: time utilization (actual occupancy / viewport duration), planned load, conflicts, free blocks, per-list allocation, schedule deviation — all recomputed for the current viewport.
- **Pomodoro** at `/timer`: presets 15/30/45/60 minutes plus a custom 15–120 range; interrupting a session requires a reason and ends the current pomodoro; interrupted sessions count toward focus minutes but not toward completed count; stats show completion rate, interrupt rate and top reasons.
- **Tab title**: the board page shows the names of unfinished tasks whose planned interval covers *right now* (scrolling when there are several); the timer page counts down per second while a pomodoro is running.
- **Bilingual UI**: one tap on the top-bar language button flips the whole interface between Chinese and English (dates, weekdays, priorities, pomodoro labels, stats and error messages included). The choice is stored in a cookie plus `localStorage`, and the first visit falls back to the browser language.
- **PIN gate**: set `GTD_PIN` and a numeric keypad login appears, backed by an HMAC-signed cookie valid for 30 days.

## Quick start

Requires **Node.js ≥ 22** (verified on v22.23.2). `node:sqlite` is still experimental, so `ExperimentalWarning: SQLite is an experimental feature` on startup is expected; if your Node version requires it, start with `--experimental-sqlite`.

```bash
git clone git@github.com:iShawnMa/gtd.git && cd gtd
npm install
npm run dev          # http://localhost:3000
```

On first open with an empty database, 3 lists and 7 sample tasks are seeded. Production build:

```bash
npm run build
npm start
```

## Environment variables

Copy `.env.example` to `.env.local` (already git-ignored) and fill in what you need:

| Variable | When it applies | Description |
|---|---|---|
| `NEXT_PUBLIC_BASE_PATH` | **build time** | Sub-path deployment such as `/gtd`; empty means root. Rebuild after changing it |
| `NEXT_OUTPUT` | **build time** | `standalone` emits `.next/standalone/server.js` (for nginx + pm2); leave empty on Vercel |
| `GTD_PIN` | runtime | Enables PIN login; empty disables auth entirely |
| `GTD_AUTH_SECRET` | runtime | HMAC key for the session cookie, 32 random chars; derived from the PIN when omitted |
| `GTD_DATA_DIR` | runtime | SQLite directory, defaults to `<cwd>/data`; on standalone it must live outside the build output |
| `GTD_DEV_ORIGINS` | dev time | Extra cross-origin LAN hosts allowed by the dev server, comma separated |

> **Gotcha**: `next dev` and `next build` read `.env.local`, but **`node server.js` and pm2-managed standalone builds do not**. Inject `GTD_PIN`, `GTD_AUTH_SECRET` and `GTD_DATA_DIR` into the process environment in production — otherwise auth silently turns off and every endpoint is wide open while the UI looks perfectly fine.

> ⚠️ **Security**: without `GTD_PIN`, all endpoints — including the full-state overwrite — are open to anyone who can reach the port. That is fine for local development only. Before exposing the app, follow the deployment section below; details in [SECURITY.md](SECURITY.md).

## Data

- File: `gtd.db` under `GTD_DATA_DIR` (WAL mode, plus `-wal` / `-shm`). Tables: `tasks`, `lists`, `settings`, `meta`, `pomodoros`.
- SQLite is the source of truth; browser `localStorage` (key `gtd.state.v1`) is a mirror and offline fallback, so the UI still loads when the server is unreachable.
- Reset: delete `gtd.db` (with `-wal`/`-shm`) and reload.
- Export/import: the gear (system) menu in the top-right corner, next to list management and people management.

### API

| Method | Path | Description |
|---|---|---|
| GET | `/api/state` | Read the whole state |
| PUT | `/api/state` | Overwrite the whole state (single transaction: clear, then insert) |
| GET | `/api/auth/session` | `{ authRequired, authed }` |
| POST | `/api/auth/login` | `{ pin }` → sets the cookie; rate limited to 5 tries / 10 min |
| POST | `/api/auth/logout` | Clears the cookie |
| GET | `/api/pomodoros` | `{ items, stats, running, serverNow }` |
| POST | `/api/pomodoros` | Start a pomodoro (returns 409 if one is already running) |
| GET/PATCH | `/api/pomodoros/{id}` | Read one / finish it (`completed`, `interrupted` with a reason, or `cancelled`) |

## Deployment option 1: Vercel

```bash
# Import the repository; the framework is detected as Next.js automatically
```

- Environment variables: set only `GTD_PIN` and `GTD_AUTH_SECRET`; leave `NEXT_PUBLIC_BASE_PATH` and `NEXT_OUTPUT` **empty**.
- Limitation you have to know about: Vercel's function filesystem is **read-only** (apart from `/tmp`, which is not shared between instances). This project persists state to a SQLite file, so **writes to `/api/state` fail on Vercel**. In practice the UI works and data lives in each browser's `localStorage` — one copy per device, no sync.
- For real persistence use the self-hosted option below, or swap `src/lib/server/db.ts` for a hosted database (Postgres, Turso, …).

## Deployment option 2: nginx + pm2 + standalone (recommended, data stays on your machine)

### 1. Build

```bash
npm ci
NEXT_OUTPUT=standalone NEXT_PUBLIC_BASE_PATH=/gtd \
  NODE_OPTIONS=--max-old-space-size=2048 npm run build
```

`npm run build` runs `next build && node scripts/css-legacy-postbuild.cjs`; the second step downgrades Tailwind v4's `@layer`, `color-mix()` and `oklab()` output so embedded browsers such as Chromium 91 can parse it. A line like `[css-legacy] … @layer 0` means it worked.

### 2. Assemble the release directory

`next build` does not copy static assets or `public/` into the standalone bundle, and you **must remove the bundled `data` directory** (otherwise the process opens an empty database and looks like your data vanished):

```bash
cd .next/standalone
cp -r ../static .next/static
cp -r ../../public ./public
rm -rf ./data
```

### 3. Start with pm2

```js
// ecosystem.config.js
module.exports = {
  apps: [
    {
      name: "gtd",
      cwd: "/var/www/gtd/standalone",
      script: "server.js",
      instances: 1,               // SQLite has a single writer — do not enable cluster mode
      env: {
        NODE_ENV: "production",
        HOSTNAME: "127.0.0.1",
        PORT: 3001,
        GTD_PIN: "your-6-digit-pin",
        GTD_AUTH_SECRET: "your-32-char-random-string",
        GTD_DATA_DIR: "/var/lib/gtd",   // must be outside the release directory
      },
    },
  ],
};
```

```bash
sudo mkdir -p /var/lib/gtd && sudo chown -R $USER /var/lib/gtd
pm2 start ecosystem.config.js && pm2 save
```

After changing env values you must run `pm2 restart gtd --update-env`, otherwise the process keeps the old ones.

### 4. nginx reverse proxy

```nginx
server {
    listen 443 ssl;
    server_name example.com;

    # Sub-path deployment: no trailing slash on proxy_pass, or the prefix gets
    # stripped and every /_next request 404s.
    location /gtd {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### 5. Verify

```bash
curl -s http://127.0.0.1:3001/gtd/api/auth/session   # expect {"authRequired":true,"authed":false}
curl -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/gtd/   # 200
curl -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/gtd/api/state  # 401
```

### 6. Upgrade without touching data

```bash
# after building the new version
cp -r .next/static  .next/standalone/.next/static
cp -r public        .next/standalone/public
rm -rf .next/standalone/data
pm2 restart gtd --update-env
```

The `pomodoros` table is created on startup with `CREATE TABLE IF NOT EXISTS`, so there is no manual migration step.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| No PIN prompt at all | standalone does not read `.env.local` | Inject `GTD_PIN` into the process env, then `pm2 restart --update-env` |
| Logged out after every restart | `GTD_AUTH_SECRET` random or missing per start | Pin it in the environment |
| Page renders but has no styles / `_next` 404 | `proxy_pass` has a trailing slash | Use `proxy_pass http://127.0.0.1:3001;` |
| Data appears to be gone | The process opened the empty `.next/standalone/data` database | Point `GTD_DATA_DIR` at the real data directory |
| Client calls `/api` instead of `/gtd/api` | Build ran without `NEXT_PUBLIC_BASE_PATH` | Rebuild with the variable set |

## Project layout

```
src/app              page entries (/ board, /timer pomodoro), /api route handlers, theme tokens
src/components       sidebar, task drawer, timeline, metrics, pomodoro, PIN gate
src/lib              types/time/layout/metrics/storage/colors/sample data, i18n dictionary, apiUrl prefix
src/lib/server       SQLite access, session auth, pomodoro service
src/store            single store (useReducer + Context, 300ms debounced writes)
scripts              Tailwind v4 → legacy-browser CSS downgrade, i18n key checker
```

## Development

```bash
npm run dev        # dev server
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
```

Every push runs `.github/workflows/ci.yml` on Node 22: `npm ci` → typecheck → lint → build. The lockfile's `resolved` entries all point at `registry.npmjs.org`; if the official registry is slow where you are, use `npm ci --registry=https://registry.npmmirror.com` locally (this does not modify the lockfile).

> Legacy browser support: `scripts/css-legacy-postbuild.cjs` post-processes the CSS after `next build` to downgrade `@layer`, `color-mix()` and `oklab()`, using the targets in `package.json` `browserslist` (default `chrome >= 91`). Drop that step if all your users are on modern browsers.

### Adding another language

`src/lib/i18n.ts` is the single source of copy: a flat `key → string` map per locale, plus `translate()` with `{placeholder}` substitution. To add a language, extend `LOCALES`/`MESSAGES` with a new dictionary, then run:

```bash
node scripts/i18n-check.cjs   # reports missing keys and keys used in code but not defined
```

## Security

The app is unauthenticated until you set `GTD_PIN` and `GTD_AUTH_SECRET`. Read [SECURITY.md](SECURITY.md) ([简体中文](SECURITY.zh-CN.md)) before exposing it to the internet.

## License

[MIT](LICENSE)