# IOC Collector (Web) — Architecture

## Overview

`ioc-collector-web` is a full TypeScript/Next.js redesign of the original Python
CLI/TUI IOC collector. It preserves the collection semantics, normalization,
date filtering, deduplication and SumoLogic CSV output of the original, while
re-architecting every layer for a public, serverless deployment on Vercel.

```
Browser (React + Tailwind)
   │  POST /api/collect            (credentials in request body, HTTPS only)
   ▼
Next.js Route Handlers (Node.js runtime on Vercel)
   ├── /api/collect    → streams NDJSON progress events → final summary + preview
   ├── /api/export     → re-serves or re-computes results → streams CSV download
   ├── /api/test-key   → validates OTX / Abuse.ch keys server-side
   └── /api/health
   ▼
Source Adapters (server-only)
   ├── MalwareBazaar  → POST mb-api.abuse.ch/api/v1  (query=get_recent)
   ├── URLhaus        → urlhaus.abuse.ch/downloads/csv_recent  (streamed parse)
   ├── OTX IP         → otx.alienvault.com/api/v1/pulses/{ip_pulse_id}
   ├── OTX Domain     → otx.alienvault.com/api/v1/pulses/{domain_pulse_id}
   ├── ViriBack       → tracker.viriback.com/dump.php
   └── C2IntelFeeds   → raw.githubusercontent.com/drb-ra/C2IntelFeeds
   ▼
Normalization → Date Filtering → Deduplication → Validation → Statistics
   ▼
CSV Generation (10-column SumoLogic format, streamed to browser)
```

## Module map

| Path | Responsibility |
|---|---|
| `src/types/ioc.ts` | Shared strict types (`IOC`, `SourceId`, `SourceRunResult`, …) |
| `src/lib/source-meta.ts` | Client-safe source metadata for the UI (no endpoints, no secrets) |
| `src/lib/schemas.ts` | Zod contracts shared by API routes and forms |
| `src/lib/dates/utils.ts` | Timestamp parsing/formatting, `+365d` validUntil, date ranges |
| `src/lib/ioc/validate.ts` | Type whitelist/remapping, confidence clamp, threat-type normalization |
| `src/lib/ioc/normalize.ts` | `buildIoc()` — the single IOC constructor used by all adapters |
| `src/lib/ioc/deduplicate.ts` | Composite-key dedup with merge semantics |
| `src/lib/ioc/statistics.ts` | Category/type/source breakdowns (TUI counting rules) |
| `src/lib/csv/writer.ts` | Row building, escaping, string + stream CSV generation |
| `src/lib/http/http.ts` | `fetchWithRetry`, body size guard, streaming line reader, RFC4180 line parser |
| `src/lib/security/*` | Sliding-window rate limiter, secret scrubbing, structured logging |
| `src/lib/cache/cache.ts` | Short-TTL in-memory result cache behind an interface (Noop available) |
| `src/lib/sources/base.ts` | Adapter interface, static-feed set, pulse-ID config |
| `src/lib/sources/*.ts` | One adapter per provider |
| `src/lib/sources/run-collection.ts` | Orchestrates sources, per-source isolation, aggregation |

## Data flow details

### Collection

All selected sources run **in parallel** via `Promise.all`. Each source is fully
isolated: any failure becomes a per-source `failed` result carrying a sanitized
message; successful sources are never affected. As each source settles, the
route handler immediately writes one NDJSON line to the response stream — this
is what powers the live progress dashboard without WebSockets or job stores.

The final event contains the summary, statistics and a bounded preview of the
deduplicated IOCs (`IOC_PREVIEW_LIMIT`, default 2000). Full results are kept
**only** inside the short-TTL in-memory result cache so that the subsequent
export can be served instantly when the same warm instance handles it.

### Export

`POST /api/export` accepts the identical request. If the result cache holds the
outcome, the cached CSV streams back immediately. Otherwise the collection
re-runs transparently and the CSV is generated from fresh data. The CSV is
chunked into a `ReadableStream` so the browser downloads progressively.

### Why no job store?

Vercel functions are ephemeral; a cross-request job store would require Redis
or similar infrastructure. The design above keeps v1 stateless-friendly:
worst case, export recomputes the collection once more. The cache layer is
abstract (`ResultCache`) so a Vercel KV/Redis implementation can replace
`MemoryResultCache` without touching any call sites.

## Serverless constraints addressed

| Constraint | Mitigation |
|---|---|
| ~200 MB MalwareBazaar ZIP | Replaced by official API `get_recent` (≤1000 latest samples). Clearly surfaced in UI + docs |
| Memory limits | URLhaus/ViriBack/C2Intel parsed via streaming line reader, never buffered whole |
| Execution time | Bounded retries (≤3 attempts), per-request timeouts, `maxDuration=60` routes |
| No filesystem | Nothing written to disk; cache is memory-only with TTL |
| Huge JSON payloads | Preview-bounded collect response; CSV streamed for full dataset |
| Client disconnects | `request.signal` propagated into upstream fetches |

## Extending with a new source

1. Add the id to `SOURCE_IDS` (`src/types/ioc.ts`) and metadata in
   `src/lib/source-meta.ts`.
2. Create an adapter implementing `SourceAdapter.collect(ctx) → IOC[]`,
   normalizing rows through `buildIoc()`.
3. Register the factory in `SOURCE_REGISTRY`
   (`src/lib/sources/registry.ts`).
4. Add fixtures + adapter test under `tests/sources/`.

No component-level changes are required — the registry drives the UI metadata
and API validation automatically.
