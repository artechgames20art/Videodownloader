# Security policy

## Reporting a vulnerability

Please email the maintainers instead of opening a public issue. Include a
description, reproduction steps and the affected route or file. We aim to reply
within 72 hours.

## Threat model

This app accepts untrusted URLs and hands them to a subprocess (`yt-dlp`) that
makes outbound network requests on the server's behalf. The relevant risks and
their mitigations:

| Risk | Mitigation |
|---|---|
| SSRF via a crafted link | `/api/analyze` and `/api/download` require a known platform host; IP literals, loopback, private ranges and metadata endpoints are rejected (`isSafePublicUrl`). |
| CLI flag injection through `selector` | Selectors are validated against a strict allowlist (`isSafeSelector`) and rejected if they start with `-`. |
| Cross-visitor history leakage | Rows are scoped to an opaque httpOnly cookie session (`src/lib/session.ts`). |
| Resource exhaustion | Concurrency and queue caps (`MAX_CONCURRENT_JOBS` / `MAX_QUEUE_LENGTH`), per-attempt wall-clock kill, periodic job janitor. |
| Tampered engine binary | Prefer binaries baked into the Docker image (`YTDLP_PATH`); the runtime download path is a convenience fallback. |
| MITM on media fetch | TLS verification is enabled (no `--no-check-certificates`). |

## Deployment guidance

Run the Docker image as the provided unprivileged user. Do not expose a public
instance without the concurrency caps in place.
