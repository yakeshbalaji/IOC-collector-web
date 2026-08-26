import { createHash } from "node:crypto";
import type { CollectOutcome, SourceRunResult } from "@/types/ioc";

export interface CachedOutcome {
  summary: CollectOutcome["summary"];
  stats: CollectOutcome["stats"];
  sources: SourceRunResult[];
  preview: CollectOutcome["iocs"];
  csv: string;
  createdAt: number;
}

export interface ResultCache {
  get(key: string): CachedOutcome | null;
  set(key: string, value: CachedOutcome): void;
}

export class NoopResultCache implements ResultCache {
  get(_key: string): CachedOutcome | null {
    return null;
  }
  set(_key: string, _value: CachedOutcome): void {}
}

export class MemoryResultCache implements ResultCache {
  private store = new Map<string, CachedOutcome>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 3
  ) {}

  get(key: string): CachedOutcome | null {
    const hit = this.store.get(key);
    if (!hit) return null;
    if (Date.now() - hit.createdAt > this.ttlMs) {
      this.store.delete(key);
      return null;
    }
    this.store.delete(key);
    this.store.set(key, hit);
    return hit;
  }

  set(key: string, value: CachedOutcome): void {
    if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next();
      if (!oldest.done) this.store.delete(oldest.value);
    }
    this.store.set(key, value);
  }
}

export function cacheKeyFromRequest(parts: {
  sources: string[];
  dateRangeJson: unknown;
}): string {
  return createHash("sha256")
    .update(
      JSON.stringify({ v: 1, sources: parts.sources, dr: parts.dateRangeJson })
    )
    .digest("hex");
}

export function getResultCache(): ResultCache {
  if ((process.env.RESULT_CACHE ?? "on").toLowerCase() === "off") {
    return new NoopResultCache();
  }
  const ttlSec = parseInt(process.env.RESULT_CACHE_TTL_SEC ?? "600", 10);
  return new MemoryResultCache(Number.isFinite(ttlSec) ? ttlSec * 1000 : 600_000);
}
