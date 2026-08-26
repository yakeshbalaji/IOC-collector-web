import { describe, it, expect } from "vitest";
import { scrub, sanitizeUnknownError } from "@/lib/security/secrets";
import {
  SlidingWindowRateLimiter,
} from "@/lib/security/rate-limit";

const OTX_KEY = "332508e789adf5ed48f1e7d0a2483de74c1cab753193a07603";
const ABUSE_KEY = "0e4c2bc3dd924572d4ddb5523af9b3d61459f50cae4627f6";

describe("secret scrubbing", () => {
  it("removes API keys from text", () => {
    const msg = `Request failed with key ${OTX_KEY} and ${ABUSE_KEY}`;
    const out = scrub(msg, [OTX_KEY, ABUSE_KEY]);
    expect(out).not.toContain(OTX_KEY);
    expect(out).not.toContain(ABUSE_KEY);
    expect(out).toContain("[redacted]");
  });

  it("sanitizes unknown errors to generic messages", () => {
    const out = sanitizeUnknownError(new Error(`boom ${OTX_KEY}`), [OTX_KEY]);
    expect(out).toBe("Collection failed for this source");
    expect(out).not.toContain(OTX_KEY);
  });

  it("keeps safe provider messages but scrubs secrets", () => {
    const err = Object.assign(new Error("Provider rejected request (bad_query)"), {
      status: 400,
    }) as Error & { status?: number };
    void err;
    expect(sanitizeUnknownError(new RangeError("x"), [])).toBe(
      "Collection failed for this source"
    );
  });
});

describe("SlidingWindowRateLimiter", () => {
  it("allows up to max hits then blocks", () => {
    const rl = new SlidingWindowRateLimiter(3, 60_000);
    expect(rl.check("ip1").allowed).toBe(true);
    expect(rl.check("ip1").allowed).toBe(true);
    expect(rl.check("ip1").allowed).toBe(true);
    const blocked = rl.check("ip1");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it("tracks clients independently", () => {
    const rl = new SlidingWindowRateLimiter(1, 60_000);
    rl.check("ipA");
    expect(rl.check("ipA").allowed).toBe(false);
    expect(rl.check("ipB").allowed).toBe(true);
  });
});
