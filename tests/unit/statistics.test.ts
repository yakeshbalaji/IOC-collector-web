import { describe, it, expect } from "vitest";
import { computeStats } from "@/lib/ioc/statistics";
import { convertType, isIPv4 } from "@/lib/ioc/validate";
import type { IOC, SourceRunResult } from "@/types/ioc";

function ioc(type: string, indicator = "x"): IOC {
  return {
    indicator,
    type,
    source: "s",
    validFrom: "",
    validUntil: "",
    confidence: 75,
    threatType: "malicious-activity",
    actors: "",
    killChain: "",
  };
}

const sources: SourceRunResult[] = [
  { source: "mb", status: "success", count: 3, durationMs: 10 },
];

describe("computeStats categories", () => {
  it("groups hash types under Hashes", () => {
    const stats = computeStats(
      [
        ioc("file:hashes.'SHA-256'"),
        ioc("file:hashes.MD5"),
        ioc("file:hashes.'SHA-1'"),
      ],
      sources
    );
    const hashes = stats.categories.find((c) => c.category === "Hashes")!;
    expect(hashes.total).toBe(3);
  });

  it("counts ipv4 and ipv6 both under IPs", () => {
    const stats = computeStats([ioc("ipv4-addr"), ioc("ipv6-addr")], sources);
    expect(stats.categories.find((c) => c.category === "IPs")!.total).toBe(2);
  });

  it("keeps domain-name and hostname in separate categories", () => {
    const stats = computeStats([ioc("domain-name"), ioc("hostname")], sources);
    const domains = stats.categories.find((c) => c.category === "Domains")!;
    const hosts = stats.categories.find((c) => c.category === "Hostnames")!;
    expect(domains.total).toBe(1);
    expect(hosts.total).toBe(1);
  });

  it("buckets unknown types under Other", () => {
    const stats = computeStats([ioc("mac-addr"), ioc("email-addr")], sources);
    expect(stats.categories.find((c) => c.category === "Other")!.total).toBe(2);
  });
});

describe("convertType", () => {
  it("returns null for unsupported types", () => {
    expect(convertType("x", "windows-scheduled-task")).toBeNull();
  });

  it("accepts all documented types", () => {
    for (const t of [
      "domain-name",
      "hostname",
      "email-addr",
      "file",
      "file:hashes.MD5",
      "file:hashes.'SHA-1'",
      "file:hashes.'SHA-2'",
      "file:hashes.'SHA-3'",
      "file:hashes.'SHA-256'",
      "ipv4-addr",
      "ipv6-addr",
      "mac-addr",
      "process",
      "url",
      "user-account",
    ]) {
      expect(convertType("x", t)?.type).toBe(t);
    }
  });
});

describe("isIPv4", () => {
  it.each([
    ["192.0.2.1", true],
    ["255.255.255.255", true],
    ["0.0.0.0", true],
    ["256.1.1.1", false],
    ["1.2.3", false],
    ["example.com", false],
  ])("%s → %s", (input, expected) => {
    expect(isIPv4(input)).toBe(expected);
  });
});
