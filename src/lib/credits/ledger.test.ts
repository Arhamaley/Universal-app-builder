import { describe, expect, it } from "vitest";
import { buildAiChargeEntry, calculateCreditBalance, canSpendCredits } from "./ledger";

describe("credit ledger", () => {
  it("sums grants, charges, and refunds accurately", () => {
    const balance = calculateCreditBalance([
      { delta: 100, reason: "monthly_grant" },
      { delta: -15, reason: "ai_run" },
      { delta: 5, reason: "refund" },
    ]);
    expect(balance).toBe(90);
  });

  it("prevents spending when balance is insufficient", () => {
    expect(canSpendCredits(10, 15)).toBe(false);
    expect(() => buildAiChargeEntry(10, 15)).toThrow(/Insufficient credits/);
  });

  it("creates a negative ledger entry when balance is sufficient", () => {
    expect(buildAiChargeEntry(50, 10)).toEqual({
      delta: -10,
      reason: "ai_run",
    });
  });
});
