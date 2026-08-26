import type { IOC } from "@/types/ioc";
import { fetchWithRetry, parseCsvLine, readLines, SafeError } from "@/lib/http/http";
import { buildIoc } from "@/lib/ioc/normalize";
import { parseTimestamp, nowUtc } from "@/lib/dates/utils";
import { isIPv4, isHttpUrl } from "@/lib/ioc/validate";
import {
  browserHeaders,
  type CollectContext,
  type SourceAdapter,
} from "@/lib/sources/base";

const FEED_URL = "https://tracker.viriback.com/dump.php";

export class ViriBackSource implements SourceAdapter {
  readonly id = "viriback" as const;

  async collect(ctx: CollectContext): Promise<IOC[]> {
    const res = await fetchWithRetry(FEED_URL, {
      headers: browserHeaders(),
      timeoutMs: 30_000,
      retries: 1,
      signal: ctx.signal,
    });

    if (!res.body) throw new SafeError("Empty provider response");

    const now = nowUtc();
    const iocs: IOC[] = [];
    let firstLine: string | null = null;

    for await (const line of readLines(res.body, ctx.signal)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      if (firstLine === null) {
        firstLine = trimmed;
        if (trimmed.slice(0, 300).toLowerCase().includes("<html")) {
          throw new SafeError("Provider returned an HTML page (feed may be down)");
        }
        const lower = trimmed.toLowerCase();
        if (lower.includes("family") || (lower.includes("url") && lower.includes("ip"))) {
          continue;
        }
      }

      const row = parseCsvLine(trimmed);
      if (row.length < 3) continue;

      const family = (row[0] ?? "").trim();
      const urlVal = (row[1] ?? "").trim();
      const ipVal = (row[2] ?? "").trim();
      const firstSeen = (row[3] ?? "").trim();

      const validFrom = parseTimestamp(firstSeen) ?? now;

      if (ipVal && isIPv4(ipVal)) {
        const ioc = buildIoc({
          indicator: ipVal,
          type: "ipv4-addr",
          validFrom,
          confidence: 85,
          actors: family,
          killChain: "command-and-control",
          source: this.id,
        });
        if (ioc) iocs.push(ioc);
      }

      if (urlVal && isHttpUrl(urlVal)) {
        const ioc = buildIoc({
          indicator: urlVal,
          type: "url",
          validFrom,
          confidence: 85,
          actors: family,
          killChain: "command-and-control",
          source: this.id,
        });
        if (ioc) iocs.push(ioc);
      }
    }

    return iocs;
  }
}
