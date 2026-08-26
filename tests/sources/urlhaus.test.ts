import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { UrlhausSource } from "@/lib/sources/urlhaus";

const fixture = readFileSync(join(__dirname, "./fixtures/urlhaus.csv"), "utf-8");

function mockFetch(body: string, contentType = "text/csv") {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(body));
      controller.close();
    },
  });
  const res = new Response(stream, { status: 200, headers: { "Content-Type": contentType } });
  Object.defineProperty(res, "url", { value: "https://urlhaus.abuse.ch/x" });
  vi.stubGlobal("fetch", vi.fn(async () => res));
}

describe("UrlhausSource", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("parses positional columns and skips comments/non-http schemes", async () => {
    mockFetch(fixture);
    const src = new UrlhausSource();
    const iocs = await src.collect({ credentials: {}, dateRange: null });

    expect(iocs).toHaveLength(2);
    expect(iocs[0].indicator).toBe("http://malicious.example.tk/payload.bin");
    expect(iocs[0].type).toBe("url");
    expect(iocs[0].confidence).toBe(90);
    expect(iocs.every((i) => i.source === "urlhaus")).toBe(true);
  });

  it("treats unparseable dateadded (trailing UTC suffix) as collection time", async () => {
    mockFetch(fixture);
    const src = new UrlhausSource();
    const iocs = await src.collect({ credentials: {}, dateRange: null });

    for (const ioc of iocs) {
      expect(Date.parse(ioc.validFrom)).not.toBeNaN();
      const vf = Date.parse(ioc.validFrom.replace(".00Z", ".000Z"));
      expect(Math.abs(vf - Date.now())).toBeLessThan(60_000);
    }
  });
});
