export const IOC_TYPES = [
  "domain-name",
  "hostname",
  "email-addr",
  "file",
  "file:hashes.MD5",
  "file:hashes.'SHA-1'",
  "file:hashes.'SHA-2'",
  "file:hashes.'SHA-3'",
  "file:hashes.'SHA-256'",
  "ipv4-addr",
  "ipv6-addr",
  "mac-addr",
  "process",
  "url",
  "user-account",
] as const;

export type IOCType = (typeof IOC_TYPES)[number];

export const THREAT_TYPES = [
  "anomalous-activity",
  "anonymization",
  "benign",
  "compromised",
  "malicious-activity",
  "attribution",
  "unknown",
] as const;

export type ThreatType = (typeof THREAT_TYPES)[number];

export interface IOC {
  indicator: string;
  type: string;
  source: string;
  validFrom: string;
  validUntil: string;
  confidence: number;
  threatType: string;
  actors: string;
  killChain: string;
  validFromEpoch?: number;
}

export const SOURCE_IDS = [
  "malwarebazaar",
  "urlhaus",
  "otx-ip",
  "otx-domain",
  "viriback",
  "c2intel",
] as const;

export type SourceId = (typeof SOURCE_IDS)[number];

export interface SourceCredentials {
  otxApiKey?: string;
  abuseAuthKey?: string;
}

export interface ResolvedDateRange {
  start: Date;
  end: Date;
}

export type DateRangeMode = "days" | "custom" | "all";

export type SourceStatus = "pending" | "running" | "success" | "failed";

export interface SourceRunResult {
  source: string;
  status: "success" | "failed";
  count: number;
  durationMs: number;
  error?: string;
  typeCounts?: Record<string, number>;
}

export interface CategoryStat {
  category: string;
  total: number;
  pct: number;
  subTypes: Array<{ type: string; label: string; count: number }>;
}

export interface CollectionSummary {
  raw: number;
  unique: number;
  duplicates: number;
  skipped: number;
}

export interface StatsBundle {
  total: number;
  byType: Record<string, number>;
  categories: CategoryStat[];
  bySource: Array<{
    source: string;
    status: SourceRunResult["status"];
    count: number;
    durationMs: number;
    typeCounts: Record<string, number>;
  }>;
}

export interface CollectOutcome {
  summary: CollectionSummary;
  stats: StatsBundle;
  iocs: IOC[];
}
