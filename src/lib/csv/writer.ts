import type { IOC } from "@/types/ioc";
import {
  clampConfidence,
  convertType,
  normalizeThreatType,
  normalizeTimestamp,
} from "@/lib/ioc/validate";

function s(v: unknown): string {
  return v === null || v === undefined ? "" : String(v).trim();
}

export function escapeCsvField(v: string): string {
  if (!v) return "";
  if (/["',\n\r]/.test(v)) {
    return '"' + v.replace(/"/g, '""') + '"';
  }
  return v;
}

export interface RowResult {
  row: string | null;
  remapped: boolean;
  skipped: boolean;
}

export function buildRow(ioc: IOC, idx: number): RowResult {
  const rawInd = s(ioc.indicator);
  const rawType = s(ioc.type);
  const converted = convertType(rawInd, rawType);
  if (!converted) {
    return { row: null, remapped: false, skipped: true };
  }

  const fields = [
    String(idx),
    converted.indicator,
    converted.type,
    s(ioc.source) || "ioc-collector",
    normalizeTimestamp(s(ioc.validFrom)),
    normalizeTimestamp(s(ioc.validUntil)),
    String(clampConfidence(ioc.confidence)),
    normalizeThreatType(s(ioc.threatType)),
    s(ioc.actors),
    s(ioc.killChain),
  ];

  return {
    row: fields.map(escapeCsvField).join(","),
    remapped: converted.remapped,
    skipped: false,
  };
}

export function generateCsv(iocs: IOC[]): string {
  const chunks: string[] = [];
  let idx = 0;
  for (const ioc of iocs) {
    idx += 1;
    const r = buildRow(ioc, idx);
    if (r.skipped || !r.row) continue;
    chunks.push(r.row);
    chunks.push("\n");
  }
  return chunks.join("");
}

const ROWS_PER_CHUNK = 2000;

export function createCsvStream(iocs: IOC[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index >= iocs.length) {
        controller.close();
        return;
      }
      const end = Math.min(index + ROWS_PER_CHUNK, iocs.length);
      const parts: string[] = [];
      let n = 0;
      for (let i = index; i < end; i++) {
        n += 1;
        const r = buildRow(iocs[i], index + n);
        if (!r.skipped && r.row) {
          parts.push(r.row, "\n");
        }
      }
      index = end;
      controller.enqueue(encoder.encode(parts.join("")));
    },
  });
}
