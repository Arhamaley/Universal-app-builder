import { describe, expect, it } from "vitest";
import { validateExternalCloneUrl } from "./ssrf";

describe("validateExternalCloneUrl", () => {
  it("accepts valid public https URLs", () => {
    const result = validateExternalCloneUrl("https://example.com/pricing");
    expect(result.valid).toBe(true);
    expect(result.normalizedUrl).toBe("https://example.com/pricing");
  });

  it("blocks localhost and loopback addresses", () => {
    expect(validateExternalCloneUrl("http://localhost:3000").valid).toBe(false);
    expect(validateExternalCloneUrl("http://localhost./admin").valid).toBe(false);
    expect(validateExternalCloneUrl("http://127.0.0.1/admin").valid).toBe(false);
    expect(validateExternalCloneUrl("http://127.0.0.1./admin").valid).toBe(false);
    expect(validateExternalCloneUrl("http://[::1]:8080").valid).toBe(false);
  });

  it("blocks cloud metadata, private IPs, and obfuscated IPv4/IPv6 literals", () => {
    expect(validateExternalCloneUrl("http://169.254.169.254/latest/meta-data").valid).toBe(false);
    expect(validateExternalCloneUrl("http://10.0.0.5").valid).toBe(false);
    expect(validateExternalCloneUrl("http://192.168.1.1").valid).toBe(false);
    expect(validateExternalCloneUrl("http://172.16.0.10").valid).toBe(false);
    expect(validateExternalCloneUrl("http://[::ffff:127.0.0.1]").valid).toBe(false);
    expect(validateExternalCloneUrl("http://2130706433").valid).toBe(false);
    expect(validateExternalCloneUrl("http://0x7f000001").valid).toBe(false);
  });

  it("blocks non-http protocols and embedded credentials", () => {
    expect(validateExternalCloneUrl("file:///etc/passwd").valid).toBe(false);
    expect(validateExternalCloneUrl("https://user:pass@example.com").valid).toBe(false);
  });
});
