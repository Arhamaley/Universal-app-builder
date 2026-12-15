import { describe, expect, it } from "vitest";
import { formatPlanLabel, isProPlanTier, PLAN_CATALOG } from "./plans";

describe("Pro billing plans & pricing catalog", () => {
  it("defines Starter ($0), Pro Monthly ($10), and Pro 6-Month ($50) plans", () => {
    const starter = PLAN_CATALOG.find((p) => p.id === "free");
    const monthly = PLAN_CATALOG.find((p) => p.id === "pro");
    const semiannual = PLAN_CATALOG.find((p) => p.id === "pro_6m");

    expect(starter?.amountUsd).toBe(0);
    expect(monthly?.amountUsd).toBe(10);
    expect(monthly?.includedCredits).toBe(500);
    expect(semiannual?.amountUsd).toBe(50);
    expect(semiannual?.includedCredits).toBe(3000);
  });

  it("identifies both monthly and 6-month plans as Pro", () => {
    expect(isProPlanTier("free")).toBe(false);
    expect(isProPlanTier(undefined)).toBe(false);
    expect(isProPlanTier("pro")).toBe(true);
    expect(isProPlanTier("pro_6m")).toBe(true);
    expect(formatPlanLabel("pro")).toBe("Pro Monthly");
    expect(formatPlanLabel("pro_6m")).toBe("Pro (6 Months)");
    expect(formatPlanLabel("free")).toBe("Starter (Free)");
  });
});
