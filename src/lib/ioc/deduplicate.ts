import type { IOC } from "@/types/ioc";
import { epochOf } from "@/lib/ioc/normalize";

export interface DedupeResult {
  unique: IOC[];
  skipped: number;
  duplicates: number;
}

function mergeCsv(a: string, b: string): string {
  const parts = new Set<string>();
  for (const piece of a.split(",")) {
    const t = piece.trim();
    if (t) parts.add(t);
  }
  for (const piece of b.split(",")) {
    const t = piece.trim();
    if (t) parts.add(t);
  }
  return Array.from(parts).sort().join(",");
}

function toIntSafe(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.trunc(n);
}

export function deduplicate(iocs: IOC[]): DedupeResult {
  const seen = new Map<string, IOC>();
  let skipped = 0;

  for (const ioc of iocs) {
    const val = ioc.indicator ?? "";
    const typ = ioc.type ?? "";
    if (!val || !typ) {
      skipped += 1;
      continue;
    }
    const key = `${val.toLowerCase()}\u0000${typ.toLowerCase()}`;
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, { ...ioc });
      continue;
    }

    const newEpoch = epochOf(ioc);
    const exEpoch = epochOf(existing);
    if (newEpoch > exEpoch) {
      existing.validFrom = ioc.validFrom;
      existing.validUntil = ioc.validUntil;
      existing.validFromEpoch = ioc.validFromEpoch;
    }

    const nc = toIntSafe(ioc.confidence);
    const ec = toIntSafe(existing.confidence);
    if (nc > ec) existing.confidence = nc;

    existing.source = mergeCsv(existing.source, ioc.source);
    existing.actors = mergeCsv(existing.actors, ioc.actors);
  }

  const unique = Array.from(seen.values());
  for (const ioc of unique) {
    delete ioc.validFromEpoch;
  }

  return {
    unique,
    skipped,
    duplicates: iocs.length - skipped - unique.length,
  };
}

export function stripInternalFields(iocs: IOC[]): IOC[] {
  return iocs.map((i) => {
    const { validFromEpoch: _ignored, ...rest } = i;
    return rest;
  });
}
