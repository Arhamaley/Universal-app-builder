import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "./session";

describe("HMAC session tokens", () => {
  it("creates and verifies a valid session token", () => {
    const token = createSessionToken({
      userId: "user_1",
      email: "founder@example.com",
      name: "Founder",
      workspaceId: "ws_demo",
      role: "owner",
    });

    const verified = verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe("user_1");
    expect(verified?.workspaceId).toBe("ws_demo");
    expect(verified?.role).toBe("owner");
  });

  it("rejects tampered tokens", () => {
    const token = createSessionToken({
      userId: "user_1",
      email: "founder@example.com",
      name: "Founder",
      workspaceId: "ws_demo",
      role: "viewer",
    });
    const [payload, sig] = token.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        userId: "user_1",
        email: "founder@example.com",
        name: "Founder",
        workspaceId: "ws_demo",
        role: "owner",
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString("base64url");

    expect(verifySessionToken(`${tamperedPayload}.${sig}`)).toBeNull();
    expect(verifySessionToken(`${payload}.invalid_sig`)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const expired = createSessionToken(
      {
        userId: "user_1",
        email: "founder@example.com",
        name: "Founder",
        workspaceId: "ws_demo",
        role: "owner",
      },
      -10,
    );
    expect(verifySessionToken(expired)).toBeNull();
  });

  it("rejects tokens with malformed payload roles or empty claims", () => {
    const forged = createSessionToken({
      userId: "",
      email: "a@b.com",
      name: "A",
      workspaceId: "ws_demo",
      role: "owner",
    });
    expect(verifySessionToken(forged)).toBeNull();
  });
});
