import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("scrypt password hashing", () => {
  it("creates unique salted hashes and verifies matching passwords", () => {
    const hashA = hashPassword("StrongPass123!");
    const hashB = hashPassword("StrongPass123!");

    expect(hashA).not.toBe(hashB);
    expect(verifyPassword("StrongPass123!", hashA)).toBe(true);
    expect(verifyPassword("WrongPass!", hashA)).toBe(false);
    expect(verifyPassword("StrongPass123!", "malformed")).toBe(false);
  });
});
