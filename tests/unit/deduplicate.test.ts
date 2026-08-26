import { describe, it, expect } from "vitest";
import { deduplicate } from "@/lib/ioc/deduplicate";
import type { IOC } from "@/types/ioc";

function ioc(partial: Partial<IOC>): IOC {
  return {
    indicator: "1.2.3.4",
    type: "ipv4-addr",
    source: "s1",
    validFrom: "2026-01-01T00:00:00.00Z",
    validUntil: "2027-01-01T00:00:00.00Z",
    confidence: 75,
    threatType: "malicious-activity",
    actors: "",
    killChain: "",
    validFromEpoch: Date.parse("2026-01-01T00:00:00Z"),
    ...partial,
  };
}

describe("deduplicate", () => {
  it("keeps first occurrence keying on lowercase indicator+type", () => {
    const result = deduplicate([
      ioc({ indicator: "EXAMPLE.COM", type: "domain-name" }),
      ioc({ indicator: "example.com", type: "domain-name", source: "s2" }),
      ioc({ indicator: "example.com", type: "hostname", source: "s3" }),
    ]);
    expect(result.unique).toHaveLength(2);
    expect(result.duplicates).toBe(1);
    expect(result.skipped).toBe(0);
  });

  it("treats domain-name and hostname as distinct categories", () => {
    const result = deduplicate([
      ioc({ indicator: "x.com", type: "domain-name" }),
      ioc({ indicator: "x.com", type: "hostname" }),
    ]);
    expect(result.unique).toHaveLength(2);
  });

  it("keeps newest validFrom/validUntil pair", () => {
    const newer = "2026-06-15T10:00:00.00Z";
    const result = deduplicate([
      ioc({ validFrom: "2026-01-01T00:00:00.00Z" }),
      ioc({
        validFrom: newer,
        validUntil: "2027-06-15T10:00:00.00Z",
        validFromEpoch: Date.parse("2026-06-15T10:00:00Z"),
        indicator: "dup.example",
      }),
      ioc({ indicator: "dup.example", validFrom: "2025-05-05T00:00:00.00Z" }),
    ]);
    const merged = result.unique.find((u) => u.indicator === "dup.example");
    expect(merged?.validFrom).toBe(newer);
    expect(merged?.validUntil).toBe("2027-06-15T10:00:00.00Z");
  });

  it("merges sources and actors as sorted unique CSV lists", () => {
    const result = deduplicate([
      ioc({ source: "c2intel", actors: "Cobaltstrike" }),
      ioc({ source: "viriback", actors: "Pony,Cobaltstrike" }),
    ]);
    expect(result.unique[0].source).toBe("c2intel,viriback");
    expect(result.unique[0].actors).toBe("Cobaltstrike,Pony");
  });

  it("keeps highest confidence", () => {
    const result = deduplicate([
      ioc({ confidence: 85 }),
      ioc({ confidence: 95 }),
      ioc({ confidence: 60 }),
    ]);
    expect(result.unique[0].confidence).toBe(95);
  });

  it("counts empty-indicator rows as skipped", () => {
    const result = deduplicate([ioc({ indicator: "" }), ioc({ type: "" })]);
    expect(result.skipped).toBe(2);
    expect(result.unique).toHaveLength(0);
  });

  it("does not mutate input array items when merging", () => {
    const a = ioc({ source: "a" });
    const b = ioc({ source: "b" });
    deduplicate([a, b]);
    expect(a.source).toBe("a");
    expect(b.source).toBe("b");
  });
});
