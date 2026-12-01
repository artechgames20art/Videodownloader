# VidGrab — production image with yt-dlp + ffmpeg baked in.
# Works on Railway, Render, Fly.io, Koyeb, DigitalOcean App Platform, any VPS.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# DATABASE_URL is only needed at runtime; a placeholder keeps the build hermetic.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
# python3 is required for the more reliable yt-dlp zipapp and for some extractors.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 ffmpeg ca-certificates curl \
 && curl -fL --retry 3 --retry-delay 2 \
      https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
      -o /usr/local/bin/yt-dlp \
 && chmod +x /usr/local/bin/yt-dlp \
 && /usr/local/bin/yt-dlp --version \
 && apt-get purge -y curl \
 && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    ENGINE_DIR=/tmp/vidgrab-engine \
    YTDLP_PATH=/usr/local/bin/yt-dlp

# Only the standalone server plus static assets — no dev dependencies in the image.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# `public/` may be absent in a checkout; copy it only when it exists.
COPY --from=build /app/public* ./public

# Run unprivileged. The engine writes only to /tmp and ENGINE_DIR.
RUN groupadd --system --gid 1001 vidgrab \
 && useradd --system --uid 1001 --gid vidgrab --create-home vidgrab \
 && mkdir -p /tmp/vidgrab-engine /tmp/vidgrab-jobs \
 && chown -R vidgrab:vidgrab /tmp/vidgrab-engine /tmp/vidgrab-jobs /app
USER vidgrab

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
