# Security Policy

**English** · [简体中文](SECURITY.zh-CN.md)

## This app is unauthenticated by default

If `GTD_PIN` is not set, every endpoint — including the full-state overwrite of `PUT /api/state` — is open to anyone who can reach the port. That is only acceptable for local `npm run dev`. **As soon as the app is exposed through nginx, a tunnel, or a public IP, you must set `GTD_PIN` and `GTD_AUTH_SECRET`** (see the deployment section of the README).

Deployment checklist:

- [ ] `GTD_PIN` is injected into the process environment (standalone / pm2 do **not** read `.env.local`); confirm with `curl -s $BASE/api/auth/session` that it returns `"authRequired":true`
- [ ] `GTD_AUTH_SECRET` is a fixed 32-character random string, not regenerated on every boot
- [ ] The Node process listens on `127.0.0.1` only, with nginx in front and HTTPS enabled (the cookie's `Secure` flag relies on `X-Forwarded-Proto`)
- [ ] `GTD_DATA_DIR` points outside the web root, and only the runtime user can read/write it (the database holds every task and pomodoro record, unencrypted)
- [ ] No `.env*` (other than `.env.example`) and no `*.db` is committed to the repository

## Known design trade-offs (not vulnerabilities)

- The session is a single HMAC-signed cookie (`gtd_session`) with **no server-side session table, so it cannot be revoked individually**; rotating `GTD_AUTH_SECRET` is the only way to invalidate every device.
- Login rate limiting is an in-process in-memory counter (5 attempts / 10 minutes / IP); it resets on restart and is not shared across instances.
- `PUT /api/state` overwrites the whole database (the front end submits the full state), so with several tabs open the last write wins.

## Reporting a vulnerability

Please report security issues privately through GitHub Security Advisories (repository Security tab → Report a vulnerability). If you use an issue, describe the impact only and do not include working exploit code. Never paste real deployment addresses or credentials into a public issue.