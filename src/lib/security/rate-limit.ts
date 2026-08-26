export interface RateLimitVerdict {
  allowed: boolean;
  retryAfterSec: number;
}

export interface RateLimiter {
  check(key: string): RateLimitVerdict;
}

interface Bucket {
  hits: number[];
}

export class SlidingWindowRateLimiter implements RateLimiter {
  private buckets = new Map<string, Bucket>();
  private lastSweep = Date.now();

  constructor(
    private readonly maxHits: number,
    private readonly windowMs: number
  ) {}

  check(key: string): RateLimitVerdict {
    const now = Date.now();
    this.sweep(now);

    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { hits: [] };
      this.buckets.set(key, bucket);
    }

    bucket.hits = bucket.hits.filter((t) => now - t < this.windowMs);

    if (bucket.hits.length >= this.maxHits) {
      const oldest = bucket.hits[0] ?? now;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((this.windowMs - (now - oldest)) / 1000)
      );
      return { allowed: false, retryAfterSec };
    }

    bucket.hits.push(now);
    return { allowed: true, retryAfterSec: 0 };
  }

  private sweep(now: number): void {
    if (now - this.lastSweep < this.windowMs) return;
    this.lastSweep = now;
    for (const [key, bucket] of this.buckets) {
      bucket.hits = bucket.hits.filter((t) => now - t < this.windowMs);
      if (bucket.hits.length === 0) this.buckets.delete(key);
    }
  }
}

export function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function makeLimiter(envSuffix: string, fallbackMax: number): RateLimiter {
  const windowSec = envInt("RATE_LIMIT_WINDOW_SEC", 60);
  const max = envInt(`RATE_LIMIT_${envSuffix}_MAX`, fallbackMax);
  return new SlidingWindowRateLimiter(max, windowSec * 1000);
}

export function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}
