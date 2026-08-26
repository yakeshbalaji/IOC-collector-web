import type {
  IOC,
  ResolvedDateRange,
  SourceCredentials,
  SourceId,
} from "@/types/ioc";

export const STATIC_FEED_IDS: ReadonlySet<string> = new Set([
  "viriback",
  "c2intel",
]);

export interface CollectContext {
  credentials: SourceCredentials;
  dateRange: ResolvedDateRange | null;
  signal?: AbortSignal;
}

export interface SourceAdapter {
  readonly id: SourceId;
  collect(ctx: CollectContext): Promise<IOC[]>;
}

export function otxIpPulseId(): string {
  return process.env.OTX_IP_PULSE_ID ?? "60ece5998a5b54a5ffe75cb4";
}

export function otxDomainPulseId(): string {
  return process.env.OTX_DOMAIN_PULSE_ID ?? "653e8484ba7c285929cb5e0d";
}

export function malwareBazaarMaxSamples(): number {
  const n = parseInt(process.env.MALWAREBAZAAR_MAX_SAMPLES ?? "1000", 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), 1000) : 1000;
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export function browserHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "User-Agent": BROWSER_UA,
    Accept: "*/*",
    ...extra,
  };
}
