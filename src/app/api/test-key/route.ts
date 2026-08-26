import { fetchWithRetry, readJsonWithLimit, SafeError } from "@/lib/http/http";
import { testKeySchema } from "@/lib/schemas";
import { getClientIp, makeLimiter } from "@/lib/security/rate-limit";
import { logEvent } from "@/lib/security/secrets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const limiter = makeLimiter("TESTKEY", 8);
const MAX_BODY_BYTES = 2_048;

function jsonError(status: number, error: string): Response {
  return Response.json(
    { valid: false, message: error },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

async function testOtxKey(key: string): Promise<boolean> {
  try {
    const res = await fetchWithRetry(
      "https://otx.alienvault.com/api/v1/user/me",
      {
        headers: { "X-OTX-API-KEY": key },
        timeoutMs: 12_000,
        retries: 1,
      }
    );
    const data = (await res.json()) as { username?: string };
    return typeof data.username === "string" && data.username.length > 0;
  } catch {
    return false;
  }
}

async function testAbuseKey(key: string): Promise<boolean> {
  try {
    const form = new URLSearchParams();
    form.set("query", "get_recent");
    form.set("limit", "1");
    const res = await fetchWithRetry("https://mb-api.abuse.ch/api/v1/", {
      method: "POST",
      body: form.toString(),
      headers: {
        "Auth-Key": key,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      timeoutMs: 15_000,
      retries: 1,
    });
    const data = (await res.json()) as { query_status?: string };
    return data.query_status === "ok";
  } catch {
    return false;
  }
}

export async function POST(req: Request): Promise<Response> {
  const ip = getClientIp(req);
  const verdict = limiter.check(`testkey:${ip}`);
  if (!verdict.allowed) {
    return jsonError(429, "Too many validation attempts. Please wait a moment.");
  }

  let body: unknown;
  try {
    body = await readJsonWithLimit(req, MAX_BODY_BYTES);
  } catch (e) {
    if (e instanceof SafeError && e.message.includes("too large")) {
      return jsonError(413, "Request payload too large");
    }
    return jsonError(400, "Malformed request body");
  }

  const parsed = testKeySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "Invalid request parameters");
  }

  const { provider, key } = parsed.data;
  logEvent("info", "testkey.attempt", { provider });

  const valid =
    provider === "otx" ? await testOtxKey(key) : await testAbuseKey(key);

  const message = valid
    ? provider === "otx"
      ? "Valid OTX credentials"
      : "Valid Abuse.ch auth key"
    : provider === "otx"
      ? "OTX rejected this key. Collection will also fail."
      : "Abuse.ch rejected this key. Collection will also fail.";

  return Response.json(
    { valid, message },
    { headers: { "Cache-Control": "no-store" } }
  );
}
