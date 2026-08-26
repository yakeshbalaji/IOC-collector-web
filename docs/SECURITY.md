# Security Model

This application is designed to run as a **public** web service that handles
user-supplied threat-intelligence provider credentials. The controls below are
implemented in code; this document explains the reasoning and residual risks.

## Credential handling

- Users enter OTX / Abuse.ch keys in the browser. Keys live **only in React
  component state** (memory) — never `localStorage`, never cookies, never URLs.
- Keys travel once per request over HTTPS to the application's own API routes,
  which forward them to providers from the server. Providers are never called
  directly from browser JS with user keys.
- Keys are excluded from: logs, error messages, telemetry, response bodies,
  cached results, and generated CSV files. `scrub()`/`sanitizeUnknownError()`
  (`src/lib/security/secrets.ts`) remove key material from any string that
  might surface to a user or log sink.
- The original Python project contained hardcoded production keys in
  `config.py`. These were **deliberately not migrated** and must be rotated by
  their owner since they existed in source form.
- "Remember my keys" was intentionally **not implemented** in v1.

## Input validation (SSRF prevention)

- All request bodies are validated with Zod schemas (`src/lib/schemas.ts`).
- `sources` is an enum of six fixed ids; there is no field anywhere in the API
  that accepts a URL. Provider endpoints are compile-time constants inside
  server-only adapters, making arbitrary-URL fetching (SSRF) impossible by
  construction.
- Custom date ranges are capped at 366 days; day presets at 365; keys are
  length/format constrained.

## Abuse prevention

- Sliding-window rate limiting per client IP, separate buckets per endpoint
  (collect is intentionally the strictest). Returns `429` + guidance.
- Request bodies capped at 16 KB; oversized payloads rejected with `413`.
- Per-source timeouts, bounded retries, and a hard route `maxDuration`.
- The limiter is in-memory; on multi-instance deployments each instance limits
  independently. The interface accepts a Redis/Upstash implementation for
  stricter global limits later (see `rate-limit.ts`).

## XSS / content safety

- Every indicator originates from external feeds and must be treated as
  attacker-controlled text. All rendering uses React's default escaping;
  `dangerouslySetInnerHTML` appears nowhere in the codebase.
- Indicators are copied via `navigator.clipboard` only.

## CSV injection

The SumoLogic target format forbids mutating indicator values (e.g. prefixing
`'` or `'=`), so formula-prefix sanitization would corrupt output compatibility.
Mitigations chosen:

1. Fields containing `,` `"` `\n` `\r` are RFC-4180 quoted with doubled inner
   quotes, which prevents column smuggling.
2. The UI renders indicators as inert text; the risk materializes only when a
   human opens the downloaded file in spreadsheet software. This tradeoff is
   documented here deliberately — consumers importing into Excel should use
   their tooling's "import as text" option.

## Transport & headers

- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin` and a restrictive
  `Permissions-Policy` are set globally (`next.config.ts`).
- API responses are `Cache-Control: no-store`.

## Error hygiene

- Provider failures map to short sanitized messages ("Authentication failed",
  "Provider unavailable (HTTP xxx)"). Stack traces are never returned.
- Server logs emit structured JSON events containing source name, status,
  counts, durations and HTTP status codes only.

## Reporting

Please report vulnerabilities privately to the repository owner. Do not open
public issues for security reports.
