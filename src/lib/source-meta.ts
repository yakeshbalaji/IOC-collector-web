import type { SourceId } from "@/types/ioc";

export interface SourceMeta {
  id: SourceId;
  label: string;
  shortLabel: string;
  description: string;
  requiresKey: boolean;
  keyProvider: "otx" | "abuse" | null;
  keyLabel: string;
  iocTypes: string;
  feedSize: "Small" | "Medium" | "Large";
  warning?: string;
}

export const SOURCE_META: Record<SourceId, SourceMeta> = {
  malwarebazaar: {
    id: "malwarebazaar",
    label: "MalwareBazaar",
    shortLabel: "MalwareBazaar",
    description: "Malware sample hashes from abuse.ch MalwareBazaar",
    requiresKey: true,
    keyProvider: "abuse",
    keyLabel: "Abuse.ch Auth Key",
    iocTypes: "SHA-256 / MD5 / SHA-1",
    feedSize: "Medium",
    warning:
      "Serverless mode uses the official API (most recent samples, max 1000). The legacy full 200 MB export cannot run inside a Vercel function.",
  },
  urlhaus: {
    id: "urlhaus",
    label: "URLhaus",
    shortLabel: "URLhaus",
    description: "Malicious URLs from abuse.ch URLhaus (recent feed)",
    requiresKey: false,
    keyProvider: null,
    keyLabel: "",
    iocTypes: "url",
    feedSize: "Large",
    warning:
      "Large feed (~90 days of URLs). Streaming parse keeps memory low but this source takes noticeably longer.",
  },
  "otx-ip": {
    id: "otx-ip",
    label: "OTX IP Pulse",
    shortLabel: "OTX IP",
    description: "AlienVault OTX IP indicator pulse",
    requiresKey: true,
    keyProvider: "otx",
    keyLabel: "AlienVault OTX API Key",
    iocTypes: "IPv4 / IPv6",
    feedSize: "Medium",
  },
  "otx-domain": {
    id: "otx-domain",
    label: "OTX Domain / Hostname",
    shortLabel: "OTX Domain",
    description: "AlienVault OTX domain & hostname pulse",
    requiresKey: true,
    keyProvider: "otx",
    keyLabel: "AlienVault OTX API Key",
    iocTypes: "domain-name / hostname",
    feedSize: "Small",
  },
  viriback: {
    id: "viriback",
    label: "ViriBack C2 Tracker",
    shortLabel: "ViriBack",
    description: "C2 server tracker (families, URLs, IPs)",
    requiresKey: false,
    keyProvider: null,
    keyLabel: "",
    iocTypes: "IPv4 / url",
    feedSize: "Small",
    warning: "Static snapshot feed — date filtering is not applied.",
  },
  c2intel: {
    id: "c2intel",
    label: "C2IntelFeeds",
    shortLabel: "C2Intel",
    description: "30-day C2 server IPv4 feed (drb-ra/C2IntelFeeds)",
    requiresKey: false,
    keyProvider: null,
    keyLabel: "",
    iocTypes: "IPv4",
    feedSize: "Small",
    warning: "Static snapshot feed — date filtering is not applied.",
  },
};

export const ALL_SOURCE_IDS: SourceId[] = [
  "malwarebazaar",
  "urlhaus",
  "otx-ip",
  "otx-domain",
  "viriback",
  "c2intel",
];
