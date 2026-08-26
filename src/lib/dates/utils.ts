import type { ResolvedDateRange } from "@/types/ioc";

const FORBIDDEN = new Set(["", "-", "n/a", "none", "null"]);

function dequote(value: string): string {
  return value.trim().replace(/^"+/, "").replace(/"+$/, "").trim();
}

function num(v: string): number {
  return parseInt(v, 10);
}

function validYmd(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1) return false;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= daysInMonth;
}

function fromParts(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
  ms: number,
  offsetMinutes = 0
): Date {
  return new Date(
    Date.UTC(y, mo - 1, d, h, mi, s, ms) - offsetMinutes * 60_000
  );
}

export function parseTimestamp(value: string | null | undefined): Date | null {
  if (typeof value !== "string") return null;
  const v = dequote(value);
  if (!v || FORBIDDEN.has(v.toLowerCase())) return null;

  let m =
    /^(\d{4})-(\d{2})-(\d{2})[ ](\d{2}):(\d{2}):(\d{2})$/.exec(v);
  if (m) {
    const [, ys, mos, ds, hs, mis, ss] = m;
    return build(ys, mos, ds, hs, mis, ss, "0");
  }

  m =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})?$/.exec(
      v
    );
  if (m) {
    const [, ys, mos, ds, hs, mis, ss, frac, tz] = m;
    if (tz && tz !== "Z" && !/^[+-]/.test(tz)) return null;
    let offset = 0;
    if (tz && /^[+-]\d{2}:\d{2}$/.test(tz)) {
      offset =
        (tz.startsWith("-") ? -1 : 1) *
        (parseInt(tz.slice(1, 3), 10) * 60 + parseInt(tz.slice(4, 6), 10));
      if (isNaN(offset)) return null;
    }
    return build(ys, mos, ds, hs, mis, ss, frac ?? "0", offset);
  }

  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (m) {
    const [, ys, mos, ds] = m;
    return build(ys, mos, ds, "0", "0", "0", "0");
  }

  m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(v);
  if (m) {
    const [, ds, mos, ys] = m;
    return build(ys, mos, ds, "0", "0", "0", "0");
  }

  m =
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(
      v
    );
  if (m) {
    const [, mos, ds, ys, hs = "0", mis, ss = "0"] = m;
    return build(ys, mos, ds, hs, mis ?? "0", ss, "0");
  }

  m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (m) {
    const [, ys, mos, ds] = m;
    return build(ys, mos, ds, "0", "0", "0", "0");
  }

  return null;
}

function build(
  ys: string,
  mos: string,
  ds: string,
  hs: string,
  mis: string,
  ss: string,
  frac: string,
  offsetMinutes = 0
): Date | null {
  const y = num(ys);
  const mo = num(mos);
  const d = num(ds);
  const h = num(hs);
  const mi = num(mis);
  const s = num(ss);
  if (h > 23 || mi > 59 || s > 59) return null;
  if (!validYmd(y, mo, d)) return null;
  const ms = Math.min(parseInt(frac.padEnd(3, "0").slice(0, 3), 10), 999);
  return fromParts(y, mo, d, h, mi, s, ms, offsetMinutes);
}

export function formatTimestamp(dt: Date): string {
  return `${dt.toISOString().slice(0, 19)}.00Z`;
}

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export function addValidUntil(validFrom: Date): Date {
  return new Date(validFrom.getTime() + YEAR_MS);
}

export function nowUtc(): Date {
  return new Date();
}

export function rangeContains(
  range: ResolvedDateRange,
  dt: Date | null | undefined
): boolean {
  if (!dt) return false;
  const t = dt.getTime();
  return range.start.getTime() <= t && t <= range.end.getTime();
}

export type DateRangeInput =
  | { mode: "days"; days: number }
  | { mode: "custom"; startDate: string; endDate: string }
  | { mode: "all" };

export function resolveDateRange(input: DateRangeInput): ResolvedDateRange | null {
  if (input.mode === "all") return null;
  const now = nowUtc();
  if (input.mode === "days") {
    return { start: new Date(now.getTime() - input.days * 86_400_000), end: now };
  }
  const start = parseTimestamp(input.startDate);
  const endRaw = parseTimestamp(input.endDate);
  if (!start || !endRaw) return null;
  const end = new Date(endRaw.getTime() + 86_400_000 - 1);
  return { start, end };
}
