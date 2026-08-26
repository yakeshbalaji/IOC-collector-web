import type { IOC } from "@/types/ioc";
import { fetchWithRetry, readLines, parseCsvLine } from "@/lib/http/http";
import { buildIoc } from "@/lib/ioc/normalize";
import { parseTimestamp } from "@/lib/dates/utils";
import {
  browserHeaders,
  type CollectContext,
  type SourceAdapter,
} from "@/lib/sources/base";

const FEED_URL = "https://urlhaus.abuse.ch/downloads/csv_recent/";

const COL_DATEADDED = 1;
const COL_URL = 2;

const MAX_LINES = 800_000;

export class UrlhausSource implements SourceAdapter {
  readonly id = "urlhaus" as const;

  async collect(ctx: CollectContext): Promise<IOC[]> {
    const res = await fetchWithRetry(FEED_URL, {
      headers: browserHeaders(),
      timeoutMs: 50_000,
      retries: 1,
      signal: ctx.signal,
    });

    if (!res.body) {
      throw new Error("Empty provider response");
    }

    const iocs: IOC[] = [];
    let lineCount = 0;

    for await (const line of readLines(res.body, ctx.signal)) {
      lineCount += 1;
      if (lineCount > MAX_LINES) break;

      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const row = parseCsvLine(trimmed);
      if (row.length <= COL_URL) continue;

      const url = (row[COL_URL] ?? "").trim().replace(/^"+|"+$/g, "");
      if (!url.startsWith("http://") && !url.startsWith("https://")) continue;

      const dateadded =
        row.length > COL_DATEADDED
          ? (row[COL_DATEADDED] ?? "").trim().replace(/^"+|"+$/g, "")
          : "";

      const ioc = buildIoc({
        indicator: url,
        type: "url",
        validFrom: parseTimestamp(dateadded),
        confidence: 90,
        source: this.id,
      });
      if (ioc) iocs.push(ioc);
    }

    return iocs;
  }
}
