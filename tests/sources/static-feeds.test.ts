import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ViriBackSource } from "@/lib/sources/viriback";
import { C2IntelSource } from "@/lib/sources/c2intel";

const viribackFixture = readFileSync(
  join(__dirname, "./fixtures/viriback_dump.csv"),
  "utf-8"
);

const c2intelFixture = readFileSync(
  join(__dirname, "./fixtures/c2intel_30day.csv"),
  "utf-8"
);

function mockStreamBody(body: string) {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(body));
      controller.close();
    },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(stream, { status: 200 }))
  );
}

describe("ViriBackSource", () => {
  beforeEach(() =>
    vi.useFakeTimers({ now: new Date("2026-08-26T10:30:00Z") })
  );
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("emits ipv4-addr and url IOCs with family as actor and C2 kill chain", async () => {
    mockStreamBody(viribackFixture);
    const src = new ViriBackSource();
    const iocs = await src.collect({ credentials: {}, dateRange: null });

    expect(iocs).toHaveLength(5);

    const ipIoc = iocs.find(
      (i) => i.indicator === "207.180.230.128"
    )!;
    expect(ipIoc.type).toBe("ipv4-addr");
    expect(ipIoc.actors).toBe("Pony");
    expect(ipIoc.killChain).toBe("command-and-control");
    expect(ipIoc.confidence).toBe(85);
    expect(ipIoc.validFrom).toBe("2019-06-01T00:00:00.00Z");

    const urlIoc = iocs.find(
      (i) => i.type === "url" && i.actors === "Quakbot"
    )!;
    expect(urlIoc.validUntil).toBe("2022-03-15T00:00:00.00Z");
  });

  it("rejects HTML responses with a clear error", async () => {
    mockStreamBody("<html><body>service unavailable</body></html>");
    const src = new ViriBackSource();
    await expect(
      src.collect({ credentials: {}, dateRange: null })
    ).rejects.toThrow(/html/i);
  });
});

describe("C2IntelSource", () => {
  beforeEach(() =>
    vi.useFakeTimers({ now: new Date("2026-08-26T10:30:00Z") })
  );
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("parses IPs with descriptions as actors", async () => {
    mockStreamBody(c2intelFixture);
    const src = new C2IntelSource();
    const iocs = await src.collect({ credentials: {}, dateRange: null });

    expect(iocs.map((i) => i.indicator)).toEqual([
      "1.15.171.190",
      "192.0.2.66",
      "198.51.100.7",
    ]);
    expect(iocs[0].actors).toBe("Possible Cobaltstrike C2 IP");
    expect(iocs[0].killChain).toBe("command-and-control");
    expect(iocs[0].confidence).toBe(85);
    expect(iocs.every((i) => i.validFrom === "2026-08-26T10:30:00.00Z")).toBe(true);
  });

  it("skips a leading non-IP header row defensively", async () => {
    mockStreamBody("ip,description\n203.0.113.9,test\n");
    const src = new C2IntelSource();
    const iocs = await src.collect({ credentials: {}, dateRange: null });
    expect(iocs).toHaveLength(1);
    expect(iocs[0].indicator).toBe("203.0.113.9");
  });
});
