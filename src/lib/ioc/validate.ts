import { IOC_TYPES, THREAT_TYPES } from "@/types/ioc";

const VALID_TYPES: ReadonlySet<string> = new Set(IOC_TYPES);

export const VALID_THREAT_TYPES: ReadonlySet<string> = new Set(THREAT_TYPES);

const THREAT_KEYWORDS: Array<[string, string]> = [
  ["malware", "malicious-activity"],
  ["c2", "malicious-activity"],
  ["botnet", "malicious-activity"],
  ["phish", "malicious-activity"],
  ["ransom", "malicious-activity"],
  ["fraud", "malicious-activity"],
  ["tor", "anonymization"],
  ["proxy", "anonymization"],
  ["vpn", "anonymization"],
  ["scan", "anomalous-activity"],
  ["brute", "anomalous-activity"],
  ["comprom", "compromised"],
  ["kev", "compromised"],
  ["apt", "attribution"],
];

const NVD_BASE = "https://nvd.nist.gov/vuln/detail/";

export function isSupportedType(type: string): boolean {
  return VALID_TYPES.has(type);
}

export interface ConvertedIndicator {
  indicator: string;
  type: string;
  remapped: boolean;
}

export function convertType(indicator: string, type: string): ConvertedIndicator | null {
  if (type === "vulnerability") {
    const cve = indicator.toUpperCase();
    const converted =
      cve.startsWith("CVE-") ? NVD_BASE + cve : indicator;
    return { indicator: converted, type: "url", remapped: true };
  }
  if (type === "mutex") {
    return { indicator, type: "file", remapped: true };
  }
  if (!VALID_TYPES.has(type)) return null;
  return { indicator, type, remapped: false };
}

export function clampConfidence(value: unknown): number {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n)) return 75;
  return Math.min(100, Math.max(1, n));
}

export function normalizeThreatType(value: string): string {
  const lv = value.trim().toLowerCase();
  if (VALID_THREAT_TYPES.has(lv)) return lv;
  for (const [keyword, mapped] of THREAT_KEYWORDS) {
    if (lv.includes(keyword)) return mapped;
  }
  return "unknown";
}

export function normalizeTimestamp(ts: string): string {
  if (!ts) return "";
  if (ts.endsWith(".00Z")) return ts;
  if (ts.endsWith(".000Z")) return ts.slice(0, -5) + ".00Z";
  if (ts.endsWith("Z") && !ts.includes(".")) return ts.slice(0, -1) + ".00Z";
  return ts;
}

const IPV4_RE =
  /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/;

export function isIPv4(value: string): boolean {
  return IPV4_RE.test(value);
}

export function isHttpUrl(value: string): boolean {
  return value.startsWith("http://") || value.startsWith("https://");
}
