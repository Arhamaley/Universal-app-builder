import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "./csrf";

describe("CSRF same-origin guard", () => {
  it("allows safe GET requests regardless of Origin", () => {
    expect(isSameOriginRequest("GET", "https://evil.com", "localhost:3000")).toBe(true);
  });

  it("allows same-origin mutations and blocks cross-origin mutations", () => {
    expect(isSameOriginRequest("POST", "http://localhost:3000", "localhost:3000")).toBe(true);
    expect(isSameOriginRequest("POST", "https://evil.com", "localhost:3000")).toBe(false);
    expect(isSameOriginRequest("DELETE", "https://attacker.site", "app.example.com")).toBe(false);
    expect(
      isSameOriginRequest("POST", null, "app.example.com", "https://evil.com/phish", "same-site"),
    ).toBe(false);
    expect(
      isSameOriginRequest("POST", null, "app.example.com", null, "cross-site"),
    ).toBe(false);
  });
});
