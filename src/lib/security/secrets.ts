import { SafeError } from "@/lib/http/http";

export function scrub(text: string, secrets: Array<string | undefined>): string {
  let out = text;
  for (const secret of secrets) {
    if (!secret || secret.length < 8) continue;
    out = out.split(secret).join("[redacted]");
  }
  return out;
}

export function sanitizeUnknownError(
  e: unknown,
  secrets: Array<string | undefined> = []
): string {
  if (e instanceof SafeError) return scrub(e.message, secrets);
  if (e instanceof DOMException && e.name === "AbortError") {
    return "Timed out or cancelled";
  }
  return scrub("Collection failed for this source", secrets);
}

export function logEvent(
  level: "info" | "warn" | "error",
  event: string,
  fields: Record<string, unknown> = {}
): void {
  const entry = {
    t: new Date().toISOString(),
    lvl: level,
    evt: event,
    ...fields,
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
