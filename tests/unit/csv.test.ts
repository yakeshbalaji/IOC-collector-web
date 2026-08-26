import { describe, it, expect } from "vitest";
import {
  buildRow,
  escapeCsvField,
  generateCsv,
} from "@/lib/csv/writer";
import { normalizeThreatType } from "@/lib/ioc/validate";
import type { IOC } from "@/types/ioc";

function ioc(partial: Partial<IOC>): IOC {
  return {
    indicator: "192.0.2.1",
    type: "ipv4-addr",
    source: "otx-ip",
    validFrom: "2026-08-01T12:00:00.00Z",
    validUntil: "2027-08-01T12:00:00.00Z",
    confidence: 75,
    threatType: "malicious-activity",
    actors: "",
    killChain: "",
    ...partial,
  };
}

describe("escapeCsvField", () => {
  it("leaves plain values untouched", () => {
    expect(escapeCsvField("plain")).toBe("plain");
  });

  it("quotes fields containing commas", () => {
    expect(escapeCsvField("a,b")).toBe('"a,b"');
  });

  it("quotes and doubles embedded quotes", () => {
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""');
  });

  it("quotes fields containing newlines", () => {
    expect(escapeCsvField("a\nb")).toBe('"a\nb"');
  });
});

describe("buildRow", () => {
  it("produces the exact SumoLogic 10-column row with no header", () => {
    const { row } = buildRow(ioc({}), 1);
    expect(row).toBe(
      "1,192.0.2.1,ipv4-addr,otx-ip,2026-08-01T12:00:00.00Z,2027-08-01T12:00:00.00Z,75,malicious-activity,,"
    );
  });

  it("remaps vulnerability CVEs to NVD urls", () => {
    const r = buildRow(ioc({ indicator: "cve-2024-1234", type: "vulnerability" }), 1);
    expect(r.remapped).toBe(true);
    expect(r.row).toContain(
      "https://nvd.nist.gov/vuln/detail/CVE-2024-1234,url,"
    );
  });

  it("remaps mutex to file type", () => {
    const r = buildRow(ioc({ indicator: "\\BaseNamedObjects\\x", type: "mutex" }), 1);
    expect(r.row?.split(",")[2]).toBe("file");
  });

  it("skips unsupported types", () => {
    const r = buildRow(ioc({ type: "windows-scheduled-task" }), 1);
    expect(r.skipped).toBe(true);
    expect(r.row).toBeNull();
  });

  it("clamps confidence into 1..100 and defaults invalid to 75", () => {
    expect(buildRow(ioc({ confidence: 500 }), 1).row?.split(",")[6]).toBe("100");
    expect(buildRow(ioc({ confidence: -5 }), 1).row?.split(",")[6]).toBe("1");
    expect(
      buildRow(ioc({ confidence: undefined as unknown as number }), 1).row?.split(",")[6]
    ).toBe("75");
  });

  it("normalizes timestamps lacking millis", () => {
    const r = buildRow(ioc({ validFrom: "2026-08-01T12:00:00Z" }), 1);
    expect(r.row?.split(",")[4]).toBe("2026-08-01T12:00:00.00Z");
  });

  it("quotes merged actor lists containing commas", () => {
    const r = buildRow(ioc({ actors: "A,B" }), 3);
    expect(r.row).toContain(',"A,B",');
  });
});

describe("generateCsv", () => {
  it("joins rows without header", () => {
    const csv = generateCsv([
      ioc({ indicator: "1.1.1.1" }),
      ioc({ indicator: "2.2.2.2" }),
    ]);
    expect(csv.split("\n")).toHaveLength(3);
    expect(csv.startsWith("1,")).toBe(true);
    expect(csv.endsWith("\n")).toBe(true);
  });
});

describe("normalizeThreatType", () => {
  it.each([
    ["malicious-activity", "malicious-activity"],
    ["ANOMALOUS-ACTIVITY", "anomalous-activity"],
  ])("passes whitelist values (%s)", (input, expected) => {
    expect(normalizeThreatType(input)).toBe(expected);
  });

  it.each([
    ["malware distribution", "malicious-activity"],
    ["C2 infrastructure", "malicious-activity"],
    ["botnet node", "malicious-activity"],
    ["phishing kit", "malicious-activity"],
    ["ransomware", "malicious-activity"],
    ["fraud site", "malicious-activity"],
    ["tor exit", "anonymization"],
    ["open proxy", "anonymization"],
    ["vpn endpoint", "anonymization"],
    ["port scanner", "anomalous-activity"],
    ["brute force", "anomalous-activity"],
    ["compromised host", "compromised"],
    ["KEV entry", "compromised"],
    ["APT campaign", "attribution"],
  ])("maps keyword %s → %s", (input, expected) => {
    expect(normalizeThreatType(input)).toBe(expected);
  });

  it("falls back to unknown", () => {
    expect(normalizeThreatType("weird gibberish")).toBe("unknown");
  });
});
