import type { CollectRequest } from "@/lib/schemas";
import { collectRequestSchema } from "@/lib/schemas";
import { resolveDateRange } from "@/lib/dates/utils";
import { runCollection } from "@/lib/sources/run-collection";
import { readJsonWithLimit, SafeError } from "@/lib/http/http";
import {
  getClientIp,
  makeLimiter,
} from "@/lib/security/rate-limit";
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

const limiter = makeLimiter("COLLECT", 4);
const MAX_BODY_BYTES = 16_384;

function jsonError(status: number, error: string): Response {
  return Response.json(
    { success: false, error },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request): Promise<Response> {
  const ip = getClientIp(req);
  const verdict = limiter.check(`collect:${ip}`);
  if (!verdict.allowed) {
    return jsonError(429, "Too many collection requests. Please wait a moment.");
  }

  let body: unknown;
  try {
    body = await readJsonWithLimit(req, MAX_BODY_BYTES);
  } catch (e) {
    return jsonError(
      e instanceof SafeError ? 413 : 400,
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
  const dateRange = resolveDateRange(request.dateRange);

  logEvent("info", "collect.start", {
    sources: request.sources,
    mode: request.dateRange.mode,
  });

  const cacheKey = cacheKeyFromRequest({
    sources: [...request.sources].sort(),
    dateRangeJson: request.dateRange,
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      };

      const cached = getResultCache().get(cacheKey);
      if (cached) {
        for (const src of cached.sources) {
          send({ type: "source", result: src });
        }
        send({
          type: "done",
          summary: cached.summary,
          stats: cached.stats,
          iocs: cached.preview,
          cached: true,
        });
        controller.close();
        return;
      }

      try {
        const run = await runCollection({
          sources: request.sources,
          dateRange,
          credentials: request.credentials,
          signal: req.signal,
          onSourceStart: (source) => {
            try {
              send({ type: "source_start", source });
            } catch {
              /* client disconnected mid-stream */
            }
          },
          onSourceResult: (result) => {
            try {
              send({ type: "source", result });
            } catch {
              /* client disconnected mid-stream */
            }
          },
        });

        const csvText = generateCsv(run.allIocs);
        const entry: CachedOutcome = {
          summary: run.outcome.summary,
          stats: run.outcome.stats,
          sources: run.sourceResults,
          preview: run.outcome.iocs,
          csv: csvText,
          createdAt: Date.now(),
        };
        getResultCache().set(cacheKey, entry);

        send({
          type: "done",
          summary: run.outcome.summary,
          stats: run.outcome.stats,
          iocs: run.outcome.iocs,
          cached: false,
        });
        controller.close();
      } catch (e) {
        logEvent("error", "collect.fatal", {
          error: e instanceof Error ? e.message.slice(0, 120) : "unknown",
        });
        try {
          send({ type: "fatal", error: "Collection failed unexpectedly" });
        } catch {
          /* ignore */
        }
        controller.close();
      }
    },
    cancel() {
      logEvent("info", "collect.client_disconnected", {});
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
