import type { IOC } from "@/types/ioc";
import { fetchWithRetry, SafeError } from "@/lib/http/http";
import { buildIoc } from "@/lib/ioc/normalize";
import { parseTimestamp } from "@/lib/dates/utils";
import {
  browserHeaders,
  otxIpPulseId,
  otxDomainPulseId,
  type CollectContext,
  type SourceAdapter,
} from "@/lib/sources/base";

const OTX_PULSE_URL = "https://otx.alienvault.com/api/v1/pulses/";

export const OTX_TYPE_MAP: Record<string, string> = {
  IPv4: "ipv4-addr",
  IPv6: "ipv6-addr",
  domain: "domain-name",
  hostname: "hostname",
  URL: "url",
  "FileHash-MD5": "file:hashes.MD5",
  "FileHash-SHA1": "file:hashes.'SHA-1'",
  "FileHash-SHA256": "file:hashes.'SHA-256'",
  email: "email-addr",
};

interface OtxIndicator {
  type?: string;
  indicator?: string;
  created?: string;
}

interface OtxPulseResponse {
  name?: string;
  indicators?: OtxIndicator[];
}

export class OtxPulseSource implements SourceAdapter {
  constructor(
    readonly id: "otx-ip" | "otx-domain",
    private readonly pulseId: () => string,
    private readonly allowedTypes: ReadonlySet<string>,
    private readonly getApiKey: () => string | undefined
  ) {}

  async collect(ctx: CollectContext): Promise<IOC[]> {
    const apiKey = this.getApiKey();
    if (!apiKey) throw new SafeError("OTX API key required");

    const res = await fetchWithRetry(
      `${OTX_PULSE_URL}${this.pulseId()}`,
      {
        headers: browserHeaders({ "X-OTX-API-KEY": apiKey }),
        timeoutMs: 30_000,
        retries: 2,
        signal: ctx.signal,
      }
    );

    let payload: OtxPulseResponse;
    try {
      payload = (await res.json()) as OtxPulseResponse;
    } catch {
      throw new SafeError("Provider returned a malformed response");
    }

    if (!Array.isArray(payload.indicators)) {
      throw new SafeError("Provider returned no indicators array");
    }

    return this.parseIndicators(payload.indicators);
  }

  private parseIndicators(raw: OtxIndicator[]): IOC[] {
    const iocs: IOC[] = [];
    for (const item of raw) {
      const otxType = item.type ?? "";
      if (!this.allowedTypes.has(otxType)) continue;

      const mapped = OTX_TYPE_MAP[otxType];
      if (!mapped) continue;

      const indicator = (item.indicator ?? "").trim();
      if (!indicator) continue;

      const ioc = buildIoc({
        indicator,
        type: mapped,
        validFrom: parseTimestamp(item.created ?? ""),
        confidence: 75,
        threatType: "malicious-activity",
        source: this.id,
      });
      if (ioc) iocs.push(ioc);
    }
    return iocs;
  }
}

export function createOtxIpSource(getApiKey: () => string | undefined): OtxPulseSource {
  return new OtxPulseSource(
    "otx-ip",
    otxIpPulseId,
    new Set(["IPv4", "IPv6"]),
    getApiKey
  );
}

export function createOtxDomainSource(getApiKey: () => string | undefined): OtxPulseSource {
  return new OtxPulseSource(
    "otx-domain",
    otxDomainPulseId,
    new Set(["domain", "hostname"]),
    getApiKey
  );
}
