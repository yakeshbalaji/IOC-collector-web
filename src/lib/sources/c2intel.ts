import type { IOC } from "@/types/ioc";
import { fetchWithRetry, parseCsvLine, readLines, SafeError } from "@/lib/http/http";
import { buildIoc } from "@/lib/ioc/normalize";
import { nowUtc } from "@/lib/dates/utils";
import { isIPv4 } from "@/lib/ioc/validate";
import {
  browserHeaders,
  type CollectContext,
  type SourceAdapter,
} from "@/lib/sources/base";

const FEED_URL =
  "https://raw.githubusercontent.com/drb-ra/C2IntelFeeds/master/feeds/IPC2s-30day.csv";

function dequote(v: string): string {
  return v.trim().replace(/^"+/, "").replace(/"+$/, "").trim();
}

export class C2IntelSource implements SourceAdapter {
  readonly id = "c2intel" as const;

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
    let checkedHeader = false;

    for await (const rawLine of readLines(res.body, ctx.signal)) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      if (!checkedHeader) {
        checkedHeader = true;
        if (trimmed.slice(0, 300).toLowerCase().includes("<html")) {
          throw new SafeError("Provider returned an HTML page");
        }
        const firstToken = dequote(parseCsvLine(trimmed)[0] ?? "");
        if (!isIPv4(firstToken)) continue;
      }

      const row = parseCsvLine(trimmed);
      if (!row.length) continue;

      const ip = dequote(row[0] ?? "");
      if (!isIPv4(ip)) continue;

      const desc = row.length > 1 ? dequote(row[1] ?? "") : "";

      const ioc = buildIoc({
        indicator: ip,
        type: "ipv4-addr",
        validFrom: now,
        confidence: 85,
        actors: desc,
        killChain: "command-and-control",
        source: this.id,
      });
      if (ioc) iocs.push(ioc);
    }

    return iocs;
  }
}
