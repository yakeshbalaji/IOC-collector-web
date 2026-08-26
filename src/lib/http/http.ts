export class SafeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeError";
  }
}

export class HttpError extends SafeError {
  readonly status: number;
  readonly retryable: boolean;

  constructor(status: number, message?: string) {
    const friendly =
      message ??
      (status === 401 || status === 403
        ? "Authentication failed (check API key)"
        : status === 429
          ? "Provider rate limit hit"
          : `Provider returned HTTP ${status}`);
    super(friendly);
    this.name = "HttpError";
    this.status = status;
    this.retryable =
      status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
  }
}

export interface FetchRetryOptions {
  timeoutMs?: number;
  retries?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  method?: "GET" | "POST";
  body?: BodyInit;
}

const BASE_DELAY_MS = 800;
const MAX_DELAY_MS = 8_000;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function delayFor(attempt: number, retryAfterHeader: string | null): number {
  if (retryAfterHeader) {
    const secs = Number(retryAfterHeader);
    if (Number.isFinite(secs) && secs >= 0 && secs <= 30) {
      return secs * 1000;
    }
  }
  return Math.min(BASE_DELAY_MS * Math.pow(2, attempt), MAX_DELAY_MS);
}

export async function fetchWithRetry(
  url: string,
  opts: FetchRetryOptions = {}
): Promise<Response> {
  const { timeoutMs = 30_000, retries = 2, signal } = opts;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onOuterAbort = () => controller.abort();
    signal?.addEventListener("abort", onOuterAbort, { once: true });

    try {
      const res = await fetch(url, {
        method: opts.method ?? "GET",
        headers: opts.headers,
        body: opts.body,
        signal: controller.signal,
        redirect: "follow",
      });
      clearTimeout(timer);
      if (!res.ok) {
        const err = new HttpError(res.status);
        res.body?.cancel().catch(() => undefined);
        if (!err.retryable || attempt === retries) throw err;
        lastError = err;
        await sleep(delayFor(attempt, res.headers.get("retry-after")));
        continue;
      }
      return res;
    } catch (e) {
      clearTimeout(timer);
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      if (e instanceof HttpError) throw e;
      lastError =
        e instanceof Error
          ? new SafeError(`Network error contacting provider`)
          : new SafeError(`Network error contacting provider`);
      if (attempt === retries) throw lastError;
      await sleep(delayFor(attempt, null));
    } finally {
      signal?.removeEventListener("abort", onOuterAbort);
    }
  }
  throw lastError ?? new SafeError("Request failed");
}

export async function readJsonWithLimit(
  req: Request,
  maxBytes: number
): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) {
    throw new SafeError("Request payload too large");
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new SafeError("Malformed JSON body");
  }
}

export async function* readLines(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  try {
    while (true) {
      if (signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).replace(/\r$/, "");
        buffer = buffer.slice(nl + 1);
        yield line;
      }
    }
    if (buffer.length > 0) {
      yield buffer.replace(/\r$/, "");
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

export function parseCsvLine(line: string): string[] {
  const row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  while (i < line.length) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += c;
      i += 1;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      i += 1;
      continue;
    }
    field += c;
    i += 1;
  }
  row.push(field);
  return row;
}
