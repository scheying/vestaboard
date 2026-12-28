# Agent guide

Pushes daily weather and birthday reminders to a Vestaboard Note, plus a small
PWA for sending messages by hand. One Cloudflare Worker serves the PWA
(`public/`) and `/api/*`, with a D1 database and one hourly cron trigger.

Setup and commands are in `README.md`. `git log` explains why things are built
the way they are.

## Where to look

- `src/index.ts`: entry point (fetch and cron)
- `src/scheduler.ts`: what is due this hour, deduplication, retries
- `src/api.ts`, `src/auth.ts`: PWA backend and password cookie
- `src/weather.ts`, `src/grid.ts`: forecast and its colour-coded layout
- `src/vestaboard.ts`: Vestaboard Cloud API client
- `wrangler.jsonc`: board size, location, timezone, send hours

## Rules that are easy to break

- This repo is **public**. Never commit secrets, names or birthdays.
- With a real `VESTABOARD_KEY` in `.dev.vars`, local sends reach the **real
  board**. Keep the placeholder unless that is intended.
- `npm run deploy` and `npm run db:remote` change production. Ask first.
- The board is 3x15. Longer text is cut off, so use `fitLines` or the grid
  helpers. It accepts one message per 15 seconds.
- Character code 62 is a heart on the Note, not a degree sign. That is why
  temperatures read `21C`.
- Cron runs in UTC. Decide what is due with `localTime()`, never a fixed offset.
- Scheduled jobs use `hour >= configured` so that failed sends retry. Claim the
  `push_log` slot before sending, and release it only for retryable errors.
- `src/charcodes.ts` and `public/charcodes.js` mirror each other. Change both.
- After changing anything in `public/`, bump `CACHE` in `public/sw.js`, or
  installed clients keep the old files.
- `/api/*` must stay closed when `APP_PASSWORD` is unset.

## Checking changes

There are no automated tests. Run `npm run typecheck`, then try the change with
`npm run dev`. "Preview weather" shows the forecast without sending it.

## Status (2026-12-28)

- The whole app was built on `feat/cloudflare-worker`, with a pull request into
  `main`. Check whether it is merged (`gh pr list --state all`) before branching.
- Built: weather, birthdays, manual messages, live board view, weather preview.
- Not checked: whether the latest commit is deployed, and whether the production
  secrets and migrations are in place. See "Production" in `README.md`.

Update this section before switching machines.
