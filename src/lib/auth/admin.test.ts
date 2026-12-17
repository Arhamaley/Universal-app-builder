import { describe, expect, it } from "vitest";
import {
  createAdminSessionToken,
  verifyAdminAccessKey,
  verifyAdminSessionToken,
} from "./admin";

describe("admin authorization & key verification", () => {
  it("verifies configured admin access key in constant time", () => {
    const prev = process.env.ADMIN_ACCESS_KEY;
    process.env.ADMIN_ACCESS_KEY = "super-secret-admin-key-2026";
    try {
      expect(verifyAdminAccessKey("super-secret-admin-key-2026")).toBe(true);
      expect(verifyAdminAccessKey("wrong-key")).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.ADMIN_ACCESS_KEY;
      else process.env.ADMIN_ACCESS_KEY = prev;
    }
  });

  it("binds HMAC-signed admin tokens strictly to the userId and checks expiry", () => {
    const token = createAdminSessionToken("user_123", "admin@example.com", 3600);
    expect(verifyAdminSessionToken(token, "user_123")).toBe(true);
    expect(verifyAdminSessionToken(token, "user_other")).toBe(false);
    expect(verifyAdminSessionToken(`${token}tampered`, "user_123")).toBe(false);

    const expired = createAdminSessionToken("user_123", "admin@example.com", -10);
    expect(verifyAdminSessionToken(expired, "user_123")).toBe(false);
  });
});
