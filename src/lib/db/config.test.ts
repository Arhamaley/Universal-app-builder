import { describe, expect, it } from "vitest";
import { getActiveGeminiModel, isGeminiConfigured, isPostgresConfigured } from "./config";

describe("database and Gemini config detection", () => {
  it("ignores placeholder DATABASE_URL values and detects real Postgres URLs", () => {
    expect(isPostgresConfigured("")).toBe(false);
    expect(
      isPostgresConfigured("postgresql://johndoe:randompassword@localhost:5432/mydb?schema=public"),
    ).toBe(false);
    expect(
      isPostgresConfigured("postgresql://user:pass@ep-cool.us-east-2.aws.neon.tech/neondb?sslmode=require"),
    ).toBe(true);
  });

  it("detects Gemini API key and default model", () => {
    expect(isGeminiConfigured("")).toBe(false);
    expect(isGeminiConfigured("AIzaFakeTestKey")).toBe(true);
    expect(getActiveGeminiModel()).toBe("gemini-flash-lite-latest");
  });
});
