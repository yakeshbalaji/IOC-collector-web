import { describe, it, expect } from "vitest";
import {
  parseTimestamp,
  formatTimestamp,
  addValidUntil,
  rangeContains,
  resolveDateRange,
} from "@/lib/dates/utils";

describe("parseTimestamp", () => {
  it("parses MalwareBazaar first_seen_utc format", () => {
    expect(parseTimestamp("2024-02-06 07:55:23")?.toISOString()).toBe(
      "2024-02-06T07:55:23.000Z"
    );
  });

  it("parses ISO with Z", () => {
    expect(parseTimestamp("2024-02-06T07:55:23Z")?.toISOString()).toBe(
      "2024-02-06T07:55:23.000Z"
    );
  });

  it("parses ISO with fractional seconds", () => {
    expect(parseTimestamp("2024-01-15T09:41:44.893Z")?.toISOString()).toBe(
      "2024-01-15T09:41:44.893Z"
    );
  });

  it("parses ISO without timezone as UTC", () => {
    expect(parseTimestamp("2024-02-06T07:55:23")?.toISOString()).toBe(
      "2024-02-06T07:55:23.000Z"
    );
  });

  it("parses date only", () => {
    expect(parseTimestamp("2024-03-01")?.toISOString()).toBe(
      "2024-03-01T00:00:00.000Z"
    );
  });

  it("parses ViriBack dd-mm-yyyy", () => {
    expect(parseTimestamp("01-06-2019")?.toISOString()).toBe(
      "2019-06-01T00:00:00.000Z"
    );
  });

  it("parses mm/dd/yyyy hh:mm", () => {
    expect(parseTimestamp("3/12/2026 11:34")?.toISOString()).toBe(
      "2026-03-12T11:34:00.000Z"
    );
  });

  it("parses yyyymmdd", () => {
    expect(parseTimestamp("20240206")?.toISOString()).toBe(
      "2024-02-06T00:00:00.000Z"
    );
  });

  it("rejects placeholder values", () => {
    expect(parseTimestamp("-")).toBeNull();
    expect(parseTimestamp("N/A")).toBeNull();
    expect(parseTimestamp("null")).toBeNull();
    expect(parseTimestamp("")).toBeNull();
  });

  it("rejects impossible dates without rolling over", () => {
    expect(parseTimestamp("2024-13-01")).toBeNull();
    expect(parseTimestamp("2024-02-30")).toBeNull();
    expect(parseTimestamp("32-12-2024")).toBeNull();
  });

  it("strips surrounding quotes", () => {
    expect(parseTimestamp('"2024-02-06 07:55:23"')?.toISOString()).toBe(
      "2024-02-06T07:55:23.000Z"
    );
  });
});

describe("formatTimestamp", () => {
  it("always emits .00Z with second precision", () => {
    const d = new Date("2026-08-26T14:03:09.512Z");
    expect(formatTimestamp(d)).toBe("2026-08-26T14:03:09.00Z");
  });
});

describe("addValidUntil", () => {
  it("adds exactly 365 days", () => {
    const out = addValidUntil(new Date("2026-08-01T12:00:00Z"));
    expect(out.toISOString()).toBe("2027-08-01T12:00:00.000Z");
  });
});

describe("rangeContains", () => {
  const range = resolveDateRange({ mode: "days", days: 30 })!;
  it("returns false for null dates (drops unparseable timestamps)", () => {
    expect(rangeContains(range, null)).toBe(false);
  });
});

describe("resolveDateRange", () => {
  it("returns null for all mode", () => {
    expect(resolveDateRange({ mode: "all" })).toBeNull();
  });

  it("computes days window ending now", () => {
    const r = resolveDateRange({ mode: "days", days: 7 })!;
    expect(r.end.getTime() - r.start.getTime()).toBeCloseTo(7 * 86_400_000, -2);
  });

  it("custom range includes the whole end day", () => {
    const r = resolveDateRange({
      mode: "custom",
      startDate: "2026-03-01",
      endDate: "2026-03-31",
    })!;
    expect(r.start.toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-03-31T23:59:59.999Z");
  });
});
