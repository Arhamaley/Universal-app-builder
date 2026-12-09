import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimiterForTests } from "./rate-limit";

describe("sliding-window rate limiter", () => {
  beforeEach(() => {
    resetRateLimiterForTests();
  });

  it("allows requests up to limit and blocks excess until window expires", () => {
    const base = 1_000_000;
    expect(checkRateLimit("ai:ws_1", 2, 10_000, base).allowed).toBe(true);
    expect(checkRateLimit("ai:ws_1", 2, 10_000, base + 1000).allowed).toBe(true);

    const blocked = checkRateLimit("ai:ws_1", 2, 10_000, base + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(8);

    // Once the first request ages out of the 10s window, the next call succeeds
    expect(checkRateLimit("ai:ws_1", 2, 10_000, base + 11_000).allowed).toBe(true);
  });
});
