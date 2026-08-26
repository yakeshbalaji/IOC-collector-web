import "server-only";
import type {
  CollectOutcome,
  IOC,
  ResolvedDateRange,
  SourceCredentials,
  SourceId,
  SourceRunResult,
} from "@/types/ioc";
import { createAdapters } from "@/lib/sources/registry";
import { STATIC_FEED_IDS } from "@/lib/sources/base";
import { rangeContains } from "@/lib/dates/utils";
import { deduplicate } from "@/lib/ioc/deduplicate";
import { computeStats } from "@/lib/ioc/statistics";
import { convertType } from "@/lib/ioc/validate";
import {
  sanitizeUnknownError,
  scrub,
  logEvent,
} from "@/lib/security/secrets";

export interface RunCollectionOptions {
  sources: SourceId[];
  dateRange: ResolvedDateRange | null;
  credentials: SourceCredentials;
  signal?: AbortSignal;
  onSourceStart?: (source: string) => void;
  onSourceResult?: (result: SourceRunResult) => void;
}

export interface CollectionRun {
  outcome: CollectOutcome;
  sourceResults: SourceRunResult[];
  allIocs: IOC[];
}

interface SlotResult extends SourceRunResult {
  iocs?: IOC[];
}

function previewLimit(): number {
  const n = parseInt(process.env.IOC_PREVIEW_LIMIT ?? "2000", 10);
  return Number.isFinite(n) && n > 0 ? n : 2000;
}

function epochDate(ioc: IOC): Date | null {
  if (typeof ioc.validFromEpoch === "number") {
    return new Date(ioc.validFromEpoch);
  }
  const d = Date.parse(ioc.validFrom);
  return Number.isNaN(d) ? null : new Date(d);
}

function describeFailure(reason: unknown): string {
  if (
    reason instanceof Error &&
    typeof (reason as { status?: number }).status === "number"
  ) {
    const status = (reason as { status?: number }).status ?? 0;
    if (status === 401 || status === 403) {
      return "API authentication failed (check your key)";
    }
    if (status === 429) return "Provider rate limit reached — retry later";
    if (status >= 500) return `Provider unavailable (HTTP ${status})`;
    return `Provider request failed (HTTP ${status})`;
  }
  return sanitizeUnknownError(reason);
}

export async function runCollection(
  opts: RunCollectionOptions
): Promise<CollectionRun> {
  const adapters = createAdapters(opts.sources, opts.credentials);
  const secretsToScrub = [
    opts.credentials.otxApiKey,
    opts.credentials.abuseAuthKey,
  ];

  const slots: SlotResult[] = new Array(adapters.length);

  const tasks = adapters.map(async (adapter, i) => {
    opts.onSourceStart?.(adapter.id);
    const startedAt = performance.now();
    try {
      let iocs = await adapter.collect({
        credentials: opts.credentials,
        dateRange: opts.dateRange,
        signal: opts.signal,
      });

      if (opts.dateRange && !STATIC_FEED_IDS.has(adapter.id)) {
        const range = opts.dateRange;
        iocs = iocs.filter((ioc) => rangeContains(range, epochDate(ioc)));
      }

      const typeCounts: Record<string, number> = {};
      for (const ioc of iocs) {
        typeCounts[ioc.type] = (typeCounts[ioc.type] ?? 0) + 1;
      }

      const result: SlotResult = {
        source: adapter.id,
        status: "success",
        count: iocs.length,
        durationMs: Math.round(performance.now() - startedAt),
        typeCounts,
        iocs,
      };
      slots[i] = result;
      logEvent("info", "source.complete", {
        source: adapter.id,
        status: "success",
        count: iocs.length,
        durationMs: result.durationMs,
      });
      opts.onSourceResult?.(toPublic(result));
    } catch (e) {
      const result: SlotResult = {
        source: adapter.id,
        status: "failed",
        count: 0,
        durationMs: Math.round(performance.now() - startedAt),
        error: scrub(describeFailure(e), secretsToScrub).slice(0, 160),
      };
      slots[i] = result;
      logEvent("warn", "source.failed", {
        source: adapter.id,
        status: "failed",
        durationMs: result.durationMs,
        error: result.error,
      });
      opts.onSourceResult?.(toPublic(result));
    }
  });

  await Promise.all(tasks);

  function toPublic(r: SlotResult): SourceRunResult {
    const { iocs: _omit, ...pub } = r;
    return pub;
  }

  const sourceResults: SourceRunResult[] = slots.map(toPublic);
  const rawIocs: IOC[] = [];
  for (const slot of slots) {
    if (slot.status === "success" && slot.iocs) {
      rawIocs.push(...slot.iocs);
    }
  }

  const deduped = deduplicate(rawIocs);

  const finalIocs: IOC[] = [];
  let filteredUnsupported = 0;
  for (const ioc of deduped.unique) {
    if (convertType(ioc.indicator, ioc.type)) {
      finalIocs.push(ioc);
    } else {
      filteredUnsupported += 1;
    }
  }

  const summary = {
    raw: rawIocs.length,
    unique: finalIocs.length,
    duplicates: deduped.duplicates,
    skipped: deduped.skipped + filteredUnsupported,
  };

  const stats = computeStats(finalIocs, sourceResults);

  logEvent("info", "collection.complete", {
    raw: summary.raw,
    unique: summary.unique,
    duplicates: summary.duplicates,
    skipped: summary.skipped,
  });

  return {
    outcome: {
      summary,
      stats,
      iocs: finalIocs.slice(0, previewLimit()),
    },
    sourceResults,
    allIocs: finalIocs,
  };
}
