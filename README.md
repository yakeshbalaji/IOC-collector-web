# IOC Collector (Web)

Threat-intelligence collection and **SumoLogic-compatible IOC CSV generation**
in the browser. A production redesign of the original Python CLI/TUI collector
as a public, serverless Next.js application.

> API credentials supplied by users are processed server-side for the lifetime
> of a single request and are not part of the application's public frontend
> bundle. They are never stored, logged, or persisted.

## Sources

| Source | Output types | Auth | Notes |
|---|---|---|---|
| MalwareBazaar | `file:hashes.'SHA-256'` / `MD5` / `'SHA-1'` | Abuse.ch Auth Key | Official API, most recent samples (≤1000). The legacy 200 MB full export cannot run in a serverless function |
| URLhaus | `url` | none | Recent ~90-day CSV, streamed parse |
| OTX IP pulse | `ipv4-addr`, `ipv6-addr` | OTX API Key | Single-request pulse fetch |
| OTX Domain/Hostname pulse | `domain-name`, `hostname` | OTX API Key | Distinct categories, never merged |
| ViriBack C2 tracker | `ipv4-addr`, `url` | none | Static snapshot — no date filtering; family → actors |
| C2IntelFeeds | `ipv4-addr` | none | Static snapshot — no date filtering; description → actors |

## CSV output

Headerless, comma-separated, exactly 10 columns:

```
id,indicator,type,source,validFrom,validUntil,confidence,threatType,actors,killChain
1,192.0.2.1,ipv4-addr,otx-ip,2026-08-01T12:00:00.00Z,2027-08-01T12:00:00.00Z,75,malicious-activity,,
```

Timestamps are UTC (`YYYY-MM-DDTHH:mm:ss.00Z`); `validUntil = validFrom + 365
days`; fields containing commas/quotes/newlines are RFC-4180 quoted. See
[docs/MIGRATION.md](docs/MIGRATION.md) for the exact behavioral contract.

## Local setup

Requires Node.js ≥ 20.

```bash
npm install
npm run dev          # http://localhost:3000
```

Optional configuration lives in `.env.example`; copy to `.env.local` if you
need to override defaults. Provider API keys are **not** configured here —
users enter them in the web UI.

## Production build

```bash
npm run build
npm run start
```

## Testing & quality

```bash
npm run typecheck    # tsc --noEmit (strict)
npm run lint         # eslint
npm test             # vitest unit + adapter tests (fixtures, no live APIs)
```

## Vercel deployment

1. Push this repository to GitHub.
2. In Vercel: **Add New → Project → Import** the repository. The Next.js
   preset is detected automatically — no build settings needed.
3. Optionally set environment variables from `.env.example` (pulse IDs,
   rate-limit knobs, cache TTL). **Do not** add provider API keys as
   environment variables; users supply their own keys through the UI at run
   time.
4. Deploy.

Routes declare `maxDuration = 60`. On the Hobby plan that is within limits;
larger collections benefit from Pro plan maximums.

## Security model

See [docs/SECURITY.md](docs/SECURITY.md). Highlights:

- Keys exist in browser memory only; sent per-request over HTTPS to this app's
  own API routes; never stored client-side or server-side.
- No arbitrary URL fetching exists anywhere — SSRF-proof by construction.
- Zod validation on every request; per-IP rate limiting with `429`s; bounded
  request sizes and execution time.
- Indicators are rendered as inert text only (no `dangerouslySetInnerHTML`).

## Date filtering

Presets: last 7 / 30 / 90 days, custom range (inclusive, ≤366 days), or all.
Filtering applies to sources whose rows carry timestamps; ViriBack and
C2IntelFeeds are static snapshots and bypass it, exactly like the original.

## Deduplication

Composite key = `lowercase(indicator) + lowercase(type)`. On collision: newest
`validFrom` (with recomputed `validUntil`) wins, highest confidence wins,
sources and actors merge into sorted unique lists.

## Architecture & migration docs

- [docs/architecture.md](docs/architecture.md)
- [docs/MIGRATION.md](docs/MIGRATION.md)
- [docs/SECURITY.md](docs/SECURITY.md)

## Troubleshooting

- **"Authentication failed"** — check the key via the *Test* button next to
  each input; keys are validated directly against the provider.
- **MalwareBazaar returns fewer hashes than expected** — by design in
  serverless mode (recent-samples API). Run the original desktop tooling for
  full-history exports.
- **Export asks to retry after a long wait** — the short-lived result cache
  expired between collect and export; the collection simply re-ran and timed
  out. Retry the export; a warm instance will serve it instantly.
- **429 responses** — public instance rate limiting; wait for the window
  indicated in the error message.
