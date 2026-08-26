# Migration Notes — Python → TypeScript

Mapping of every component of the original CLI application to its new home,
followed by the definitive list of behavior deltas.

## Component mapping

| Original (Python) | New (TypeScript) | Notes |
|---|---|---|
| `main.py` | `src/lib/sources/run-collection.ts` + `/api/collect` | Thread pool → parallel adapters; report JSON → streamed summary |
| `config.py` | `src/lib/sources/base.ts` + `.env.example` | Hardcoded keys removed entirely; pulse IDs now env-overridable defaults |
| `sources/base_source.py` | `src/lib/sources/base.ts` + `lib/http/http.ts` | Retry/backoff generalized; filesystem cache dropped; SSL `verify=False` hack dropped |
| `sources/abuse_ch.py` (MalwareBazaar) | `src/lib/sources/malwarebazaar.ts` | ZIP download replaced by official API (see deviations) |
| `sources/abuse_ch.py` (URLhaus) | `src/lib/sources/urlhaus.ts` | Streaming line parser replaces full-text split |
| `sources/otx.py` | `src/lib/sources/otx.ts` | Same pulse endpoints, same type map, bounded retries |
| `sources/viriback.py` | `src/lib/sources/viriback.py` → `.ts` | Identical parsing incl. dd-mm-yyyy dates and HTML guard |
| `sources/c2intel.py` | `src/lib/sources/c2intel.ts` | Identical parsing |
| `utils/date_utils.py` | `src/lib/dates/utils.ts` | Same parse format list & precedence, same output format |
| `utils/deduplicator.py` | `src/lib/ioc/deduplicate.ts` | Same key, same merge rules |
| `utils/csv_writer.py` | `src/lib/csv/writer.ts` | Byte-for-byte row semantics |
| `utils/validators.py` | Zod schemas in `src/lib/schemas.ts` | Stronger: range caps added |
| `utils/tui.py` | `CollectionProgress.tsx`, `ResultsSummary.tsx`, `IOCTable.tsx` | Counting rules preserved in `statistics.ts`; terminal dashboard retired |

## Preserved exactly

- 10-column headerless SumoLogic CSV; quote-only-when-needed escaping.
- `validUntil = validFrom + 365 days`; timestamp format
  `YYYY-MM-DDTHH:mm:ss.00Z`.
- Dedup key `lower(indicator)+lower(type)`; newest validFrom wins; highest
  confidence wins; sources/actors merged as sorted unique CSV lists.
- Type remaps: `vulnerability→url` (+ NVD link conversion), `mutex→file`;
  unsupported types skipped at write time.
- Threat-type whitelist + keyword normalization order.
- OTX type map incl. `domain` vs `hostname` remaining distinct categories.
- ViriBack/C2Intel static-feed status (date filter bypassed).
- MalwareBazaar hash length validation (64/32/40) and confidence 95.
- URLhaus positional columns and confidence 90.
- Category counting rules (IPs = otx-ip+viribank+c2intel, etc.).

## Deliberate deviations

1. **MalwareBazaar feed strategy.** The legacy app downloaded
   `full.csv.zip` (~200 MB) and unzipped it locally — impossible inside Vercel
   function memory/time limits. The new adapter uses the official
   `POST https://mb-api.abuse.ch/api/v1/` API with `query=get_recent`
   (max 1000 samples ⇒ ≤3000 hash IOCs). Semantics per row (hashes,
   `first_seen_utc`, confidence 95, threat type) are identical; coverage is
   limited to the most recent samples. The UI displays this limitation on the
   source card.
2. **Retry budgets.** OTX previously retried 10 times with waits up to 60 s
   (~5 min worst case). Serverless caps require ≤3 attempts with exponential
   backoff (≤8 s) honoring `Retry-After`. 401/403 are never retried.
3. **TLS verification.** The old `verify=False` corporate-proxy workaround is
   removed; all provider traffic uses standard certificate validation.
4. **Filesystem cache.** Replaced by an optional in-memory result cache with a
   10-minute TTL behind the `ResultCache` interface (`NoopResultCache`
   available); nothing touches disk.
5. **Custom end-date inclusivity.** Legacy parsed `--end-date YYYY-MM-DD` as
   midnight UTC, silently excluding most of that day. The web UI treats the
   end date as inclusive (end-of-day UTC) for usability. Days/custom/all modes
   otherwise behave identically.
6. **Range cap.** Custom ranges are limited to 366 days as public-endpoint
   abuse prevention (legacy allowed arbitrary ranges).
7. **"Unique" definition.** The legacy JSON report counted post-dedup rows
   before dropping unsupported types, while the CSV wrote fewer. The web
   summary counts what will actually be written (post-dedup AND post-type-
   validation); skipped rows are reported explicitly.
8. **Report/log files.** `collection_report.json` / `ioc_collector.log` are
   replaced by structured stdout logging plus the API summary itself.

## Known limitations

- URLhaus `dateadded` values carry a trailing ` UTC` suffix that no parser in
  the original accepted either; such rows fall back to collection time as
  their validFrom (matching legacy behavior).
- The in-memory rate limiter and result cache are per-instance; multi-instance
  deployments get independent windows/caches. Interfaces allow swapping in
  Redis-backed implementations without call-site changes.
