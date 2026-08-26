import type { CategoryStat, IOC, SourceRunResult, StatsBundle } from "@/types/ioc";

export const CATEGORY_ORDER = [
  "Hashes",
  "IPs",
  "URLs",
  "Domains",
  "Hostnames",
  "Other",
] as const;

export const TYPE_META: Record<string, { category: string; label: string }> = {
  "ipv4-addr": { category: "IPs", label: "IPv4 Addresses" },
  "ipv6-addr": { category: "IPs", label: "IPv6 Addresses" },
  url: { category: "URLs", label: "URLs" },
  "domain-name": { category: "Domains", label: "Domains" },
  hostname: { category: "Hostnames", label: "Hostnames" },
  "file:hashes.'SHA-256'": { category: "Hashes", label: "SHA-256 Hashes" },
  "file:hashes.MD5": { category: "Hashes", label: "MD5 Hashes" },
  "file:hashes.'SHA-1'": { category: "Hashes", label: "SHA-1 Hashes" },
  "file:hashes.'SHA-2'": { category: "Hashes", label: "SHA-2 Hashes" },
  "file:hashes.'SHA-3'": { category: "Hashes", label: "SHA-3 Hashes" },
  "email-addr": { category: "Other", label: "Email Addresses" },
  "mac-addr": { category: "Other", label: "MAC Addresses" },
};

function categoryOf(type: string): string {
  return TYPE_META[type]?.category ?? "Other";
}

function buildCategories(
  byType: Record<string, number>
): CategoryStat[] {
  const totals: Record<string, number> = {};
  for (const cat of CATEGORY_ORDER) totals[cat] = 0;
  let all = 0;
  for (const [type, count] of Object.entries(byType)) {
    const cat = categoryOf(type);
    totals[cat] = (totals[cat] ?? 0) + count;
    all += count;
  }

  const rows: CategoryStat[] = [];
  for (const cat of CATEGORY_ORDER) {
    const total = totals[cat] ?? 0;
    if (total === 0) continue;
    const subTypes = Object.entries(byType)
      .filter(([type]) => categoryOf(type) === cat)
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => ({
        type,
        label: TYPE_META[type]?.label ?? type,
        count,
      }));
    rows.push({
      category: cat,
      total,
      pct: all > 0 ? (total / all) * 100 : 0,
      subTypes,
    });
  }
  return rows;
}

export function computeStats(
  iocs: IOC[],
  sourceResults: SourceRunResult[]
): StatsBundle {
  const byType: Record<string, number> = {};
  for (const ioc of iocs) {
    const t = ioc.type || "unknown";
    byType[t] = (byType[t] ?? 0) + 1;
  }

  return {
    total: iocs.length,
    byType,
    categories: buildCategories(byType),
    bySource: sourceResults.map((s) => ({
      source: s.source,
      status: s.status,
      count: s.count,
      durationMs: s.durationMs,
      typeCounts: s.typeCounts ?? {},
    })),
  };
}
