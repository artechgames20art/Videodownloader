# VidGrab

Paste a link from **YouTube, TikTok, Instagram, Facebook, X (Twitter) or Pinterest**
and download the video in 4K, 1440p, 1080p, 720p — or extract the audio as MP3.

Built with Next.js 16, React 19, Tailwind CSS v4 and TypeScript, with
[yt-dlp](https://github.com/yt-dlp/yt-dlp) + FFmpeg as the download engine and
PostgreSQL (Drizzle ORM) for per-browser history.

---

## Quick start

```bash
npm install
cp .env.example .env        # optional — the app runs without a database
npm run dev                 # http://localhost:3000
```

The first request provisions the engine: VidGrab looks for `yt-dlp` and `ffmpeg`
on `PATH` and, if they are missing, downloads portable builds into `.engine/`.
On Debian/Ubuntu the simplest setup is the system packages:

```bash
sudo apt-get install -y ffmpeg python3
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
  -o /usr/local/bin/yt-dlp && sudo chmod +x /usr/local/bin/yt-dlp
```

## Environment variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `DATABASE_URL` | no | — | PostgreSQL connection string. Without it the app still works; history is just not persisted. |
| `YTDLP_PATH` | no | auto | Absolute path to a `yt-dlp` binary. |
| `FFMPEG_PATH` | no | auto | Absolute path to `ffmpeg`. Needed for 4K merges and MP3. |
| `ENGINE_DIR` | no | `.engine/` | Where portable engine builds are cached. |
| `MAX_CONCURRENT_JOBS` | no | `2` | Parallel downloads before requests are queued. |
| `MAX_QUEUE_LENGTH` | no | `12` | Queue depth before new jobs get `429`. |

## How a download works

```
POST /api/analyze ──► yt-dlp -J ──► formats list (quality, codec, size)
        │
        ▼
POST /api/download ──► job created ──► yt-dlp -f <selector> (+ ffmpeg merge)
        │                                   │
        ▼                                   ▼
GET /api/download/status?id=…  ◄──── progress / speed / ETA  (polled)
        │
        ▼
GET /api/download/file?id=…  ──► streamed file (supports HTTP Range/resume)
```

Job state lives in memory and files live in `tmpdir()/vidgrab-jobs`, so the app
is designed for **one long-lived instance**. A background janitor deletes job
files after 30 minutes.

## Hosting: read this before choosing Vercel

The download engine needs a writable disk, an `ffmpeg` binary and long-lived
processes. Vercel Functions provide none of those, so on Vercel VidGrab runs in
**metadata mode**: you can paste a link and inspect every available quality and
file size, but the *Save* action is disabled with an explanation. The UI says so;
it never offers a button that cannot work.

For real downloads use the included Dockerfile on Railway, Render, Fly.io, Koyeb,
DigitalOcean App Platform or any VPS. See **[DEPLOY.md](./DEPLOY.md)**.

## Deploying to Vercel in 2 minutes

See **[VERCEL-QUICKSTART.md](./VERCEL-QUICKSTART.md)**. The short version: extract the
folder, drag it into [vercel.com/new](https://vercel.com/new), deploy, then **turn off
Deployment Protection** (Settings → Deployment Protection → Vercel Authentication →
Disabled) or visitors will only ever see a Vercel login screen.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint (must be clean) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest unit tests |
| `npm run verify` | lint + typecheck + test + build |
| `npm run db:generate` | Generate a Drizzle migration after editing `src/db/schema.ts` |

## Security notes

* `/api/analyze` and `/api/download` both enforce the platform allowlist. Downloads
  additionally reject IP literals, loopback, private ranges and metadata endpoints
  so the endpoint cannot be used as an SSRF proxy.
* Format selectors are validated against a strict character set, so a request
  cannot smuggle extra CLI flags into the `yt-dlp` invocation.
* History is scoped to an opaque per-browser cookie; one visitor can never read or
  clear another visitor's records.
* TLS verification is enabled for every engine download.

## Legal

VidGrab is a technical tool. Only download content you own, that is in the public
domain, or that the creator has licensed for reuse. You are responsible for
complying with each platform's terms of service and with copyright law in your
country.

## License

MIT — see [LICENSE](./LICENSE).
