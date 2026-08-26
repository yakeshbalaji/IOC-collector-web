import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  createOtxDomainSource,
  createOtxIpSource,
} from "@/lib/sources/otx";

const fixture = JSON.parse(
  readFileSync(join(__dirname, "./fixtures/otx_pulse.json"), "utf-8")
) as unknown;

function mockFetch(payload: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }))
  );
}

describe("OtxPulseSource type mapping", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("otx-ip keeps IPv4/IPv6 only, mapped correctly", async () => {
    mockFetch(fixture);
    const src = createOtxIpSource(() => "k".repeat(32));
    const iocs = await src.collect({
      credentials: { otxApiKey: "k".repeat(32) },
      dateRange: null,
    });

    const types = iocs.map((i) => i.type).sort();
    expect(types).toEqual(["ipv4-addr", "ipv6-addr"]);
    const v6 = iocs.find((i) => i.type === "ipv6-addr")!;
    expect(v6.indicator).toBe("2001:db8::dead:beef");
    expect(v6.confidence).toBe(75);
    expect(v6.source).toBe("otx-ip");
  });

  it("otx-domain keeps domain-name and hostname distinct", async () => {
    mockFetch(fixture);
    const src = createOtxDomainSource(() => "k".repeat(32));
    const iocs = await src.collect({
      credentials: { otxApiKey: "k".repeat(32) },
      dateRange: null,
    });

    const domain = iocs.find((i) => i.type === "domain-name");
    const hostname = iocs.find((i) => i.type === "hostname");
    expect(domain?.indicator).toBe("evil-domain.example");
    expect(hostname?.indicator).toBe("c2.evil.example");
    expect(iocs.some((i) => i.type === "url")).toBe(false);
    expect(iocs.some((i) => i.type.startsWith("file"))).toBe(false);
  });

  it("parses fractional-second created timestamps", async () => {
    mockFetch(fixture);
    const src = createOtxIpSource(() => "k".repeat(32));
    const iocs = await src.collect({
      credentials: { otxApiKey: "k".repeat(32) },
      dateRange: null,
    });
    const v4 = iocs.find((i) => i.type === "ipv4-addr")!;
    expect(v4.validFrom).toBe("2024-01-15T09:41:44.00Z");
  });

  it("sends the API key via header, never in URL or body", async () => {
    const key = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(fixture), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const src = createOtxIpSource(() => key);
    await src.collect({ credentials: { otxApiKey: key }, dateRange: null });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toContain("/api/v1/pulses/");
    expect(url).not.toContain(key);
    expect((init.headers as Record<string, string>)["X-OTX-API-KEY"]).toBe(key);
  });
});
