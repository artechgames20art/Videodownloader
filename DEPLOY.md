# Deployment

VidGrab is a Next.js app plus a download engine (`yt-dlp` + `ffmpeg`). The engine
needs a writable disk, a real `ffmpeg` binary and processes that live longer than a
serverless function, so **pick a container host for full functionality**.

| Host | Downloads | Notes |
|---|---|---|
| Railway / Render / Fly.io / Koyeb / any VPS | ✅ Yes | Use the included `Dockerfile`. Recommended. |
| Vercel | ⚠️ Metadata only | The UI runs in metadata mode; *Save* is disabled. See below. |

---

## Docker (recommended)

```bash
docker build -t vidgrab .
docker run -p 3000:3000 -e DATABASE_URL=postgresql://… vidgrab
```

The image installs `python3`, `ffmpeg` and `yt-dlp`, runs as an unprivileged user
and exposes a `HEALTHCHECK` on `/api/health`.

### Railway (~5 minutes)

1. Push this repository to GitHub.
2. [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo**.
   Railway detects the `Dockerfile` automatically.
3. In the same project: **+ New → Database → PostgreSQL**.
4. App service → **Variables** → `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`.
5. App service → **Settings → Networking → Generate Domain**.

The history table is created automatically on first boot; no manual migration.

### Render

New **Web Service** → your repo → Runtime **Docker**. Add a **PostgreSQL**
instance and set `DATABASE_URL` to its *Internal Database URL*.

### Fly.io

```bash
fly launch --no-deploy
fly secrets set DATABASE_URL=postgresql://…
fly deploy
```

---

## Vercel (metadata mode)

Deploying to Vercel is supported, but Vercel Functions **cannot run the download
engine**:

| Limitation | Effect |
|---|---|
| No `ffmpeg` / `python3` in the runtime | 4K merges and MP3 conversion are impossible |
| Ephemeral, per-instance `/tmp` | A file written by one request is invisible to the next |
| Execution time limits | 300 MB merges exceed the function budget |
| Datacenter IPs get challenged | YouTube may answer "Sign in to confirm you're not a bot" |

VidGrab detects `process.env.VERCEL` and switches the UI to **metadata mode**: you
can inspect every quality and file size, and `/api/download` returns `503` with a
clear message instead of starting a job that is guaranteed to fail.

```bash
npm i -g vercel
vercel link
# Dashboard → Storage → Neon/Postgres (DATABASE_URL is injected automatically)
vercel --prod
```

To get working downloads while keeping Vercel for the frontend, run the Docker
image on Railway/Render/Fly and proxy `/api/download*` to it from `next.config.ts`
`rewrites` (or serve the whole app from the container host instead).

---

## Database migrations

`src/db/schema.ts` is the source of truth. After editing it:

```bash
npm run db:generate     # writes ./drizzle/000N_*.sql
```

At boot, `src/instrumentation.ts` creates the table if it is missing and applies
lightweight `IF NOT EXISTS` upgrades, so a fresh deployment needs no manual step.

## Healthcheck

`GET /api/health` reports database reachability, whether `yt-dlp` and `ffmpeg`
were found, whether the runtime is serverless, and current job capacity. It
returns `503` when a configured database is unreachable.
