import type { CollectRequest } from "@/lib/schemas";
import { collectRequestSchema } from "@/lib/schemas";
import { resolveDateRange } from "@/lib/dates/utils";
import { runCollection } from "@/lib/sources/run-collection";
import { readJsonWithLimit, SafeError } from "@/lib/http/http";
import { getClientIp, makeLimiter } from "@/lib/security/rate-limit";
import {
  getResultCache,
  cacheKeyFromRequest,
  type CachedOutcome,
} from "@/lib/cache/cache";
import { logEvent } from "@/lib/security/secrets";
import { generateCsv } from "@/lib/csv/writer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const limiter = makeLimiter("EXPORT", 10);
const MAX_BODY_BYTES = 16_384;

function jsonError(status: number, error: string): Response {
  return Response.json({ success: false, error }, { status });
}

function timestampName(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `iocs_${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(
    d.getUTCDate()
  )}_${p(d.getUTCHours())}${p(d.getUTCMinutes())}.csv`;
}

async function obtainOutcome(
  request: CollectRequest,
  signal: AbortSignal
): Promise<{ csv: string; count: number }> {
  const cacheKey = cacheKeyFromRequest({
    sources: [...request.sources].sort(),
    dateRangeJson: request.dateRange,
  });

  const cached = getResultCache().get(cacheKey);
  if (cached) {
    return { csv: cached.csv, count: cached.summary.unique };
  }

  const dateRange = resolveDateRange(request.dateRange);
  const run = await runCollection({
    sources: request.sources,
    dateRange,
    credentials: request.credentials,
    signal,
  });

  const csv = generateCsv(run.allIocs);

  const entry: CachedOutcome = {
    summary: run.outcome.summary,
    stats: run.outcome.stats,
    sources: run.sourceResults,
    preview: run.outcome.iocs,
    csv,
    createdAt: Date.now(),
  };
  getResultCache().set(cacheKey, entry);

  return { csv, count: run.outcome.summary.unique };
}

export async function POST(req: Request): Promise<Response> {
  const ip = getClientIp(req);
  const verdict = limiter.check(`export:${ip}`);
  if (!verdict.allowed) {
    return jsonError(429, "Too many export requests. Please wait a moment.");
  }

  let body: unknown;
  try {
    body = await readJsonWithLimit(req, MAX_BODY_BYTES);
  } catch (e) {
    return jsonError(
      e instanceof SafeError && e.message.includes("too large") ? 413 : 400,
      e instanceof SafeError && e.message.includes("too large")
        ? "Request payload too large"
        : "Malformed request body"
    );
  }

  const parsed = collectRequestSchema.safeParse(body);
  if (!parsed.success) {
    const first =
      parsed.error.issues[0]?.message ?? "Invalid request parameters";
    return jsonError(400, first);
  }

  const request: CollectRequest = parsed.data;

  try {
    const { csv, count } = await obtainOutcome(request, req.signal);
    logEvent("info", "export.served", { unique: count });

    return new Response(createCsvStreamFromString(csv), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${timestampName()}"`,
        "X-Ioc-Count": String(count),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    logEvent("error", "export.failed", {
      error: e instanceof Error ? e.message.slice(0, 120) : "unknown",
    });
    return jsonError(500, "Export failed. Please retry the collection.");
  }
}

function createCsvStreamFromString(csv: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const CHUNK = 1024 * 512;
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= csv.length) {
        controller.close();
        return;
      }
      const slice = csv.slice(offset, offset + CHUNK);
      offset += CHUNK;
      controller.enqueue(encoder.encode(slice));
    },
  });
}
