import type { IOC } from "@/types/ioc";
import {
  addValidUntil,
  formatTimestamp,
  nowUtc,
  parseTimestamp,
} from "@/lib/dates/utils";

export interface BuildIocOptions {
  indicator: string;
  type: string;
  validFrom?: Date | null;
  confidence?: number;
  threatType?: string;
  actors?: string;
  killChain?: string;
  source?: string;
  now?: Date;
}

export function buildIoc(opts: BuildIocOptions): IOC | null {
  const indicator = opts.indicator.trim();
  if (!indicator || !opts.type) return null;

  let validFromDt = opts.validFrom ?? opts.now ?? nowUtc();
  validFromDt = new Date(validFromDt.getTime());
  const validUntilDt = addValidUntil(validFromDt);

  return {
    indicator,
    type: opts.type,
    source: opts.source ?? "",
    validFrom: formatTimestamp(validFromDt),
    validUntil: formatTimestamp(validUntilDt),
    confidence: opts.confidence ?? 75,
    threatType: opts.threatType ?? "malicious-activity",
    actors: opts.actors ?? "",
    killChain: opts.killChain ?? "",
    validFromEpoch: validFromDt.getTime(),
  };
}

export function epochOf(ioc: IOC): number {
  if (typeof ioc.validFromEpoch === "number") return ioc.validFromEpoch;
  const parsed = parseTimestamp(ioc.validFrom);
  return parsed ? parsed.getTime() : 0;
}
