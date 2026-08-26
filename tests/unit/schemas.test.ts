import { describe, it, expect } from "vitest";
import {
  collectRequestSchema,
  testKeySchema,
} from "@/lib/schemas";

const base = {
  sources: ["urlhaus"],
  dateRange: { mode: "days", days: 30 },
};

describe("collectRequestSchema (security validation)", () => {
  it("accepts a valid request without credentials for keyless sources", () => {
    const r = collectRequestSchema.safeParse(base);
    expect(r.success).toBe(true);
  });

  it("rejects unknown source ids", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      sources: ["https://evil.example.com/feed"],
    });
    expect(r.success).toBe(false);
  });

  it("rejects arbitrary URL strings as sources", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      sources: ["http://169.254.169.254/latest/meta-data"],
    });
    expect(r.success).toBe(false);
  });

  it("requires OTX credentials when otx source selected", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      sources: ["otx-ip"],
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0].message).toContain("OTX");
    }
  });

  it("requires abuse.ch credentials when malwarebazaar selected", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      sources: ["malwarebazaar"],
    });
    expect(r.success).toBe(false);
  });

  it("accepts otx source when credential provided", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      sources: ["otx-ip"],
      credentials: { otxApiKey: "abcdef1234567890abcdef1234567890" },
    });
    expect(r.success).toBe(true);
  });

  it("caps days at 365", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      dateRange: { mode: "days", days: 400 },
    });
    expect(r.success).toBe(false);
  });

  it("rejects malformed custom dates", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      dateRange: { mode: "custom", startDate: "2026-99-01", endDate: "2026-10-01" },
    });
    expect(r.success).toBe(false);
  });

  it("rejects inverted custom ranges", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      dateRange: { mode: "custom", startDate: "2026-05-01", endDate: "2026-04-01" },
    });
    expect(r.success).toBe(false);
  });

  it("rejects excessive custom ranges (>366 days)", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      dateRange: { mode: "custom", startDate: "2024-01-01", endDate: "2026-01-02" },
    });
    expect(r.success).toBe(false);
  });

  it("rejects empty source lists", () => {
    const r = collectRequestSchema.safeParse({ ...base, sources: [] });
    expect(r.success).toBe(false);
  });

  it("rejects non-hex abuse keys", () => {
    const r = collectRequestSchema.safeParse({
      ...base,
      sources: ["malwarebazaar"],
      credentials: { abuseAuthKey: "; DROP TABLE users; --" },
    });
    expect(r.success).toBe(false);
  });
});

describe("testKeySchema", () => {
  it("only accepts known providers", () => {
    expect(
      testKeySchema.safeParse({ provider: "otx", key: "a".repeat(32) }).success
    ).toBe(true);
    expect(
      testKeySchema.safeParse({ provider: "unknown", key: "a".repeat(32) }).success
    ).toBe(false);
  });

  it("enforces key length bounds", () => {
    expect(testKeySchema.safeParse({ provider: "otx", key: "short" }).success).toBe(
      false
    );
    expect(testKeySchema.safeParse({ provider: "otx", key: "k".repeat(200) }).success)
      .toBe(false);
  });
});
